"""P2-13 案件事实板：四分区结构化 + 事实状态流转。

设计原则（对齐任务口径）：
- 复用 FactSet / structure_facts / enrich_fact_set 与词表构件，不另起事实模型；
- 四分区：当事人与关系 parties / 时间线 timeline / 争议焦点 disputed_focus /
  证据矩阵 evidence_matrix，字段口径与意见书 OpinionFactsSection 一致；
- 状态流转唯一入口 confirm/retract（带依据与操作记录）：假设/待核实事实只能
  停留在 pending/to_verify，必须经确认（confirm 必填依据）才进入 confirmed，
  confirmed 可撤回改回 pending；
- 后端无状态：板数据由前端持有、请求整体传入，服务端做纯函数校验——案情
  不落服务端存储（与 BYOK / 隐私铁律一致）；
- 只有 confirmed 事实能投影为意见书的已确认依据（project_to_fact_set 保证）；
  规则抽取无 LLM，demo_note 显式标注。
"""

import re
from datetime import datetime, timezone

from app.models.schemas import (
    EvidenceEntry,
    Fact,
    FactBoard,
    FactBoardEvent,
    FactSet,
    FactStatusLog,
    FocusNode,
    PartyNode,
)
from app.services.facts_service import (
    _EVIDENCE_RE,
    _extract_unique,
    enrich_fact_set,
    structure_facts,
)

# ---- 当事人角色词表（按法域适配：CN 为主，其余法域回退通用角色）----
_ROLE_RULES: list[tuple[re.Pattern, str]] = [
    (re.compile(r"劳动者|员工|职工|雇员|申请人"), "劳动者"),
    (re.compile(r"用人单位|用工单位|雇主|发包方|公司|单位|企业|工厂"), "用人单位"),
    (re.compile(r"原告"), "原告"),
    (re.compile(r"被告|被申请人"), "被告"),
    (re.compile(r"房东|出租人"), "出租人"),
    (re.compile(r"租客|承租人"), "承租人"),
    (re.compile(r"消费者|买家|买受人|买方"), "消费者/买方"),
    (re.compile(r"商家|卖家|卖方|出卖人|平台|店家"), "商家/卖方"),
    (re.compile(r"保险公司"), "保险人"),
    (re.compile(r"医院"), "医疗机构"),
    (re.compile(r"学校|培训机构"), "教育机构"),
]

# 对向关系（仅词表可判定时标注，绝不脑补）
_RELATION_PAIRS: list[tuple[frozenset[str], str]] = [
    (frozenset({"劳动者", "用人单位"}), "劳动关系"),
    (frozenset({"出租人", "承租人"}), "租赁关系"),
    (frozenset({"消费者/买方", "商家/卖方"}), "买卖（消费）关系"),
    (frozenset({"原告", "被告"}), "诉讼对抗关系"),
    (frozenset({"申请人", "被申请人"}), "仲裁申请关系"),
]

# ---- 证据类型词表（先专后宽：鉴定/证人/视听 → 电子数据 → 书证兜底）----
_EVIDENCE_TYPE_RULES: list[tuple[re.Pattern, str]] = [
    (re.compile(r"鉴定"), "鉴定意见"),
    (re.compile(r"证人"), "证人证言"),
    (re.compile(r"录音|录像|视频|照片"), "视听资料"),
    (
        re.compile(r"聊天记录|微信记录|短信|工资流水|银行流水|转账记录|考勤记录|打卡记录|社保记录"),
        "电子数据",
    ),
]


def _utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _status_of(fact_type: str) -> str:
    """FactType → FactStatus 映射：confirmed 保持；to_verify 保持；假设/主张归 pending。"""
    if fact_type == "confirmed":
        return "confirmed"
    if fact_type == "to_verify":
        return "to_verify"
    return "pending"  # assumption / claim（待确认/假设）


def _source_of(fact_type: str) -> str:
    """事件信息来源：待核实类 →「待核实」；其余（当事人陈述）→「陈述」。"""
    return "待核实" if fact_type == "to_verify" else "陈述"


# ============ 四分区构建 ============


def _build_parties(party_names: list[str], facts: list[Fact]) -> list[PartyNode]:
    """当事人节点：角色按词表适配；关系仅在词表可判定对向对时标注。"""
    nodes: list[PartyNode] = []
    for i, name in enumerate(party_names):
        role = ""
        for pattern, r in _ROLE_RULES:
            if pattern.search(name):
                role = r
                break
        source_text = next(
            (f.text for f in facts if name in f.text), ""
        )
        nodes.append(
            PartyNode(
                party_id=f"P{i + 1}",
                name=name,
                role=role,
                source_text=source_text,
            )
        )
    # 对向关系（双向标注，词表判定，不脑补）
    roles = {n.role for n in nodes if n.role}
    for pair, relation in _RELATION_PAIRS:
        if pair <= roles:
            for n in nodes:
                if n.role in pair and not n.relation:
                    n.relation = relation
    return nodes


def _build_events(fact_set: FactSet) -> list[FactBoardEvent]:
    """时间线事件：沿用 TimelineCard（已排序）口径，附来源/状态/时间明确标注。"""
    events: list[FactBoardEvent] = []
    for i, card in enumerate(fact_set.timeline):
        time_known = card.sort_key != "9999-99-99" and bool(card.date_label)
        events.append(
            FactBoardEvent(
                event_id=f"T{i + 1}",
                date_label=card.date_label,
                sort_key=card.sort_key,
                time_known=time_known,
                event_text=card.event_text,
                source=_source_of(card.fact_type),
                status=_status_of(card.fact_type),
                fact_type=card.fact_type,
            )
        )
    return events


def _build_evidence(
    fact_set: FactSet, events: list[FactBoardEvent]
) -> list[EvidenceEntry]:
    """证据矩阵：材料名称/类型（词表映射）、证明的事实节点、方向与状态保守默认。"""
    entries: list[EvidenceEntry] = []
    for i, name in enumerate(fact_set.evidence_materials):
        etype = "书证"  # 兜底：书证（词表未命中不乱归类）
        for pattern, t in _EVIDENCE_TYPE_RULES:
            if pattern.search(name):
                etype = t
                break
        proves = [e.event_id for e in events if name in e.event_text]
        entries.append(
            EvidenceEntry(
                evidence_id=f"E{i + 1}",
                name=name,
                evidence_type=etype,
                proves_event_ids=proves,
            )
        )
    return entries


def _build_focus(
    fact_set: FactSet,
    events: list[FactBoardEvent],
    evidence: list[EvidenceEntry],
) -> list[FocusNode]:
    """争议焦点：主张类事实原文，不改写；关联文本相同的原事件与原文提及的证据。"""
    focus_nodes: list[FocusNode] = []
    for i, focus_text in enumerate(fact_set.disputed_focus):
        related_events = [e.event_id for e in events if e.event_text == focus_text]
        mentioned = set(_extract_unique(_EVIDENCE_RE, focus_text))
        related_evidence = [ev.evidence_id for ev in evidence if ev.name in mentioned]
        focus_nodes.append(
            FocusNode(
                focus_id=f"F{i + 1}",
                focus=focus_text,
                related_event_ids=related_events,
                related_evidence_ids=related_evidence,
            )
        )
    return focus_nodes


def _status_counts(events: list[FactBoardEvent]) -> dict[str, int]:
    counts = {"pending": 0, "confirmed": 0, "to_verify": 0}
    for e in events:
        counts[e.status] += 1
    return counts


def build_fact_board(
    narrative: str | None = None,
    fact_set: FactSet | None = None,
    jurisdiction: str = "CN",
) -> FactBoard:
    """案情叙述或已结构化事实集合 → 四分区案件事实板。

    narrative 入口复用 structure_facts（规则抽取，确定性）；fact_set 入口直接
    消费咨询/意见书输出，保证与既有链路同一套事实模型。
    """
    if fact_set is None:
        if not narrative or not narrative.strip():
            raise ValueError("narrative 与 fact_set 至少提供一个")
        fact_set = structure_facts(narrative)
    fact_set = enrich_fact_set(fact_set.model_copy(deep=True))

    events = _build_events(fact_set)
    evidence = _build_evidence(fact_set, events)
    focus = _build_focus(fact_set, events, evidence)

    return FactBoard(
        jurisdiction=jurisdiction,  # type: ignore[arg-type]
        parties=_build_parties(fact_set.parties, fact_set.facts),
        timeline=events,
        disputed_focus=focus,
        evidence_matrix=evidence,
        to_verify_items=list(fact_set.missing_items or []),
        counts=_status_counts(events),
        ai_extracted=False,
        demo_note="演示抽取：规则分句 + 词表匹配，无 LLM 参与；事实状态以用户确认为准。",
    )


# ============ 事实状态流转（唯一入口，带校验与留痕） ============


def transition_fact(
    board: FactBoard,
    target_id: str,
    action: str,
    basis: str = "",
    actor: str = "user",
) -> tuple[FactBoard, FactStatusLog]:
    """单条事实状态流转。

    - confirm：pending/to_verify → confirmed；**必须提供依据**（基于哪条陈述
      或证据），留操作记录；已是 confirmed 拒绝重复确认。
    - retract：confirmed → pending；留操作记录。

    假设/待核实事实进入 confirmed 的唯一路径就是本函数的 confirm 动作——
    不存在绕过确认直接置 confirmed 的写路径（EvidenceLink 只更新证据条目）。
    """
    idx = next((i for i, e in enumerate(board.timeline) if e.event_id == target_id), None)
    if idx is None:
        raise KeyError(f"事实节点不存在: {target_id}")
    event = board.timeline[idx]

    if action == "confirm":
        if event.status == "confirmed":
            raise ValueError(f"事实 {target_id} 已是已确认状态，不能重复确认")
        if not basis or not basis.strip():
            raise ValueError("确认操作必须提供依据（基于哪条陈述或证据），以便留痕")
        new_status = "confirmed"
    elif action == "retract":
        if event.status != "confirmed":
            raise ValueError(f"事实 {target_id} 不是已确认状态，无法撤回")
        new_status = "pending"
    else:
        raise ValueError(f"未知操作: {action}")

    log = FactStatusLog(
        ts=_utcnow_iso(),
        actor=actor,
        action=action,  # type: ignore[arg-type]
        target_id=target_id,
        target_text=event.event_text,
        basis=basis.strip(),
    )
    new_events = [
        e.model_copy(update={"status": new_status}) if i == idx else e
        for i, e in enumerate(board.timeline)
    ]
    new_board = board.model_copy(
        update={
            "timeline": new_events,
            "logs": [*board.logs, log],
            "counts": _status_counts(new_events),
        }
    )
    return new_board, log


def link_evidence(
    board: FactBoard,
    evidence_id: str,
    proves_event_ids: list[str] | None = None,
    focus_ids: list[str] | None = None,
    status: str | None = None,
    direction: str | None = None,
    notes: str | None = None,
) -> FactBoard:
    """证据关联更新：证据 ↔ 事实节点 / 争议焦点绑定（双向同步 + 存在性校验）。

    不触碰事实状态——confirmed 只能经 transition_fact 产生。
    """
    eidx = next(
        (i for i, e in enumerate(board.evidence_matrix) if e.evidence_id == evidence_id),
        None,
    )
    if eidx is None:
        raise KeyError(f"证据不存在: {evidence_id}")

    event_ids = {e.event_id for e in board.timeline}
    bad_events = [i for i in (proves_event_ids or []) if i not in event_ids]
    if bad_events:
        raise ValueError(f"关联的事实节点不存在: {', '.join(bad_events)}")

    focus_id_set = {f.focus_id for f in board.disputed_focus}
    bad_focus = [i for i in (focus_ids or []) if i not in focus_id_set]
    if bad_focus:
        raise ValueError(f"关联的争议焦点不存在: {', '.join(bad_focus)}")

    entry = board.evidence_matrix[eidx]
    update: dict = {}
    if proves_event_ids is not None:
        update["proves_event_ids"] = proves_event_ids
    if status is not None:
        update["status"] = status
    if direction is not None:
        update["direction"] = direction
    if notes is not None:
        update["notes"] = notes
    new_matrix = [
        entry.model_copy(update=update) if i == eidx else e
        for i, e in enumerate(board.evidence_matrix)
    ]

    # 焦点侧反向同步 related_evidence_ids（追加去重，不移除既有关联）
    new_focus: list[FocusNode] = []
    for f in board.disputed_focus:
        if focus_ids and f.focus_id in focus_ids:
            merged = list(dict.fromkeys([*f.related_evidence_ids, evidence_id]))
            new_focus.append(f.model_copy(update={"related_evidence_ids": merged}))
        else:
            new_focus.append(f)

    return board.model_copy(update={"evidence_matrix": new_matrix, "disputed_focus": new_focus})


# ============ 投影：事实板 → FactSet（与意见书事实分层对齐） ============


def _project_fact_type(event: FactBoardEvent) -> str:
    """事件状态 → FactSet 四分类投影。

    铁律：只有 status == confirmed 的事实才投影为 confirmed（可作意见书
    法律适用与风险定级依据）；pending 中原本是假设/主张的保留原语义
    （意见书显式标注），其余（含撤回回退的）保守归 to_verify。
    """
    if event.status == "confirmed":
        return "confirmed"
    if event.status == "to_verify":
        return "to_verify"
    if event.fact_type in ("assumption", "claim"):
        return event.fact_type
    return "to_verify"


def project_to_fact_set(board: FactBoard) -> FactSet:
    """事实板 → FactSet（意见书 /api/opinion 的 fact_board 入口走这里）。"""
    facts: list[Fact] = []
    timeline = []
    for e in board.timeline:
        fact_type = _project_fact_type(e)
        facts.append(
            Fact(
                text=e.event_text,
                fact_type=fact_type,  # type: ignore[arg-type]
                date_label=e.date_label if e.time_known else None,
            )
        )
        timeline.append(
            {
                "date_label": e.date_label,
                "sort_key": e.sort_key,
                "event_text": e.event_text,
                "fact_type": fact_type,
            }
        )
    counts = {"confirmed": 0, "to_verify": 0, "assumption": 0, "claim": 0}
    for f in facts:
        counts[f.fact_type] += 1
    return FactSet(
        facts=facts,
        timeline=timeline,  # type: ignore[arg-type]
        counts=counts,
        parties=[p.name for p in board.parties],
        disputed_focus=[f.focus for f in board.disputed_focus],
        evidence_materials=[ev.name for ev in board.evidence_matrix],
        missing_items=list(board.to_verify_items),
    )
