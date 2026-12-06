"""场景问卷后端：提交校验 + 案情摘要聚合（无状态，复用既有事实构件）。

口径（对齐任务红线）：
- 无状态：会话/进度由前端持有，后端只做「定义查询 / 字段级校验 / 摘要聚合」，
  不引入数据库持久化；
- 作答全部视为「当事人陈述」：聚合进 fact_set 后 fact_type 只会是
  confirmed(规则)/to_verify/assumption/claim，**绝不出现在 confirmed 状态**——
  confirmed 唯一入口是 /api/facts/transition 的 confirm（必填依据留痕）；
- 不脑补：未提供的可选字段 → missing_items（待核实）；假设/待核实事实与
  已确认事实严格隔离（pending 与 confirmed 分层）；
- 注入扫描：所有自由文本作答先过 scan_untrusted（与 /api/ask、/api/facts/board
  同一守卫），命中 → 400；
- 422 字段级错误：指明「哪一步哪一项」（step_id + field_id + code + message）；
- 摘要聚合复用 structure_facts / enrich_fact_set / build_fact_board 既有构件，
  输出 CaseSummary（narrative + fact_set + fact_board + 待核实项），可直接投影到
  事实板与意见书 fact_set/fact_board 输入。
"""

import re

from app.core.security import scan_untrusted
from app.models.schemas import (
    CaseSummary,
    FactSet,
    PartyInfoEntry,
    QuestionnaireDefinition,
    QuestionnaireIssue,
    QuestionnaireSummaryRequest,
    QuestionnaireSubmitRequest,
    QuestionnaireSubmitResponse,
    StepAnswer,
)
from app.services.facts_board_service import build_fact_board
from app.services.facts_service import enrich_fact_set, structure_facts
from app.services.questionnaire_defs import get_definition

# 日期口径：ISO（2024-5 / 2024-5-1 / 2024/5/1）或中文（2024年5月 / 2024年5月1日）
_DATE_ISO = re.compile(r"^\d{4}[-/]\d{1,2}([-/]\d{1,2})?日?$")
_DATE_CN = re.compile(r"^\d{4}年\d{1,2}月(\d{1,2}日)?$")


def _is_valid_date(s: str) -> bool:
    s = s.strip()
    return bool(_DATE_ISO.match(s) or _DATE_CN.match(s))

_TEXT_TYPES = {"short_text", "long_text", "date"}


def _definition(scenario_id: str, jurisdiction: str) -> QuestionnaireDefinition:
    """取定义；未知场景/未开放法域 → KeyError（路由转 404）。"""
    return get_definition(scenario_id, jurisdiction)


def _iter_fields(defn: QuestionnaireDefinition):
    """遍历 (step, field) 全字段。"""
    for step in defn.steps:
        for field in step.fields:
            yield step, field


def _scan_texts(texts: list[str]) -> str | None:
    """自由文本注入扫描（与全站同一守卫）。命中返回 400 文案，否则 None。"""
    for t in texts:
        if not t:
            continue
        scan = scan_untrusted(t)
        if not scan.safe:
            return scan.detail
    return None


def _collect_text_values(defn: QuestionnaireDefinition, answers: list[StepAnswer]) -> list[str]:
    by_step = {a.step_id: a.answers for a in answers}
    texts: list[str] = []
    for step, field in _iter_fields(defn):
        val = by_step.get(step.step_id, {}).get(field.field_id)
        if field.type in _TEXT_TYPES:
            if isinstance(val, str):
                texts.append(val)
        elif field.type == "party_info":
            if isinstance(val, list):
                for entry in val:
                    if isinstance(entry, dict):
                        texts.append(str(entry.get("name", "")))
                        texts.append(str(entry.get("note", "")))
        elif field.type == "multi_choice":
            if isinstance(val, list):
                texts.extend(str(v) for v in val)
    return texts


def _validate_step(
    defn: QuestionnaireDefinition, answers: list[StepAnswer], whole: bool
) -> list[QuestionnaireIssue]:
    """字段级校验。whole=True 校验全部字段；否则只校验已提交步骤内的字段。"""
    issues: list[QuestionnaireIssue] = []
    step_map = {s.step_id: s for s in defn.steps}
    submitted = {a.step_id: a.answers for a in answers}

    for step, field in _iter_fields(defn):
        step_def = step_map[step.step_id]  # 占位保持映射一致性
        step_id = step_def.step_id
        if not whole and step_id not in submitted:
            continue
        answers_map = submitted.get(step_id, {})
        val = answers_map.get(field.field_id)
        has_value = val is not None and val != "" and val != []

        if field.required and not has_value:
            issues.append(
                QuestionnaireIssue(
                    step_id=step_id,
                    field_id=field.field_id,
                    code="required",
                    message=f"「{field.label}」为必填项",
                )
            )
            continue

        if not has_value:
            continue  # 可选未提供 → 不算错误（进待核实缺项）

        if field.type == "single_choice":
            legal = {o.value for o in field.options}
            if str(val) not in legal:
                issues.append(
                    QuestionnaireIssue(
                        step_id=step_id,
                        field_id=field.field_id,
                        code="invalid_option",
                        message=f"「{field.label}」所选值不在选项列表中",
                    )
                )
        elif field.type == "multi_choice":
            legal = {o.value for o in field.options}
            bad = [v for v in val if str(v) not in legal]
            if bad:
                issues.append(
                    QuestionnaireIssue(
                        step_id=step_id,
                        field_id=field.field_id,
                        code="invalid_option",
                        message=f"「{field.label}」含非法选项：{'、'.join(str(b) for b in bad)}",
                    )
                )
        elif field.type in ("short_text", "long_text"):
            if field.max_length and len(str(val)) > field.max_length:
                issues.append(
                    QuestionnaireIssue(
                        step_id=step_id,
                        field_id=field.field_id,
                        code="text_too_long",
                        message=f"「{field.label}」超过 {field.max_length} 字上限",
                    )
                )
        elif field.type == "date":
            if not _is_valid_date(str(val)):
                issues.append(
                    QuestionnaireIssue(
                        step_id=step_id,
                        field_id=field.field_id,
                        code="date_invalid",
                        message=f"「{field.label}」日期格式不合法（需 YYYY-MM-DD 或 YYYY年M月D日）",
                    )
                )
        elif field.type == "party_info":
            for i, entry in enumerate(val):
                if not isinstance(entry, dict):
                    issues.append(
                        QuestionnaireIssue(
                            step_id=step_id,
                            field_id=field.field_id,
                            code="party_incomplete",
                            message=f"「{field.label}」第 {i + 1} 项当事人信息结构不完整",
                        )
                    )
                    continue
                name = str(entry.get("name", "")).strip()
                if not name:
                    issues.append(
                        QuestionnaireIssue(
                            step_id=step_id,
                            field_id=field.field_id,
                            code="party_incomplete",
                            message=f"「{field.label}」第 {i + 1} 项缺少当事人姓名/称谓",
                        )
                    )
    return issues


def _missing_fields(defn: QuestionnaireDefinition, answers: list[StepAnswer]) -> list[str]:
    """未提供字段 → 显式缺项（不脑补）。

    摘要路径（不阻断）：必填与可选字段只要未答都算缺项——必填未答意味着
    事实缺口，同样显式进待核实而非脑补补齐（阻断式校验走 submit 422）。
    """
    submitted = {a.step_id: a.answers for a in answers}
    gaps: list[str] = []
    for step, field in _iter_fields(defn):
        val = submitted.get(step.step_id, {}).get(field.field_id)
        has_value = val is not None and val != "" and val != []
        if not has_value:
            gaps.append(f"{field.label}（未提供，待核实）")
    return gaps


def _render_value(field, val: object) -> str:
    """作答值 → 叙述文本（选择类用 label 词面，party_info 展开）。"""
    if field.type in ("single_choice", "short_text", "date"):
        s = str(val)
        label_map = {o.value: (o.label or o.value) for o in field.options}
        return label_map.get(s, s)
    if field.type == "multi_choice":
        label_map = {o.value: (o.label or o.value) for o in field.options}
        return "、".join(label_map.get(str(v), str(v)) for v in val)
    if field.type == "party_info":
        parts: list[str] = []
        for entry in val:
            if not isinstance(entry, dict):
                continue
            p = PartyInfoEntry.model_validate(entry)
            txt = f"{p.name}"
            if p.role:
                txt += f"（{p.role}）"
            parts.append(txt)
        return "、".join(parts)
    return str(val)


def build_narrative(defn: QuestionnaireDefinition, answers: list[StepAnswer]) -> str:
    """已答字段 → 客观案情叙述（标签：值 拼接；未答跳过）。

    诉求提示句 ask_prompt 是用户请求，不是案件事实，禁止拼入 narrative；
    由 CaseSummary.ask_prompt 独立字段回传，避免下游 structure_facts 误抽为事实。
    """
    submitted = {a.step_id: a.answers for a in answers}
    sentences: list[str] = []
    for step, field in _iter_fields(defn):
        val = submitted.get(step.step_id, {}).get(field.field_id)
        if val is None or val == "" or val == []:
            continue
        sentences.append(f"{field.label}：{_render_value(field, val)}")
    head = f"【{defn.scenario_id}】"
    body = "；".join(sentences)
    return f"{head}{body}。" if body else f"{head}（未提供有效作答）"


def _downgrade_confirmed(fact_set: FactSet) -> FactSet:
    """问卷聚合铁律：当事人陈述不得进 confirmed。

    规则抽取的「confirmed」语义（既成事实口吻）在问卷语境下只是当事人的
    主张/陈述，未经 /api/facts/transition confirm（带依据留痕）不得视为已确认。
    统一降级为 claim（主张），状态层因此绝不含 confirmed（pending/confirmed 隔离）。
    """
    for f in fact_set.facts:
        if f.fact_type == "confirmed":
            f.fact_type = "claim"
    for c in fact_set.timeline:
        if c.fact_type == "confirmed":
            c.fact_type = "claim"
    counts = {"confirmed": 0, "to_verify": 0, "assumption": 0, "claim": 0}
    for f in fact_set.facts:
        counts[f.fact_type] += 1
    fact_set.counts = counts
    return fact_set


def _aggregate_summary(
    defn: QuestionnaireDefinition,
    answers: list[StepAnswer],
    jurisdiction: str,
) -> CaseSummary:
    """校验通过后的摘要聚合：客观 narrative + 独立 ask_prompt + fact_set + fact_board 投影 + 待核实项。

    口径：ask_prompt 是用户诉求，不进入 narrative / fact_set；
    全部事实 = 当事人陈述（未经确认）；规则抽取给出的 confirmed 语义
    统一降级为 claim（_downgrade_confirmed），状态层因此绝不含 confirmed——
    confirmed 唯一入口是 /api/facts/transition 的 confirm（必填依据留痕）。
    """
    narrative = build_narrative(defn, answers)
    fact_set: FactSet = structure_facts(narrative) if narrative.strip() else FactSet(
        facts=[], timeline=[], counts={"confirmed": 0, "to_verify": 0, "assumption": 0, "claim": 0}
    )
    fact_set = enrich_fact_set(fact_set)
    fact_set = _downgrade_confirmed(fact_set)

    # 问卷缺项（未提供的可选字段）并入待核实，不脑补
    missing = _missing_fields(defn, answers)
    merged_missing = list(dict.fromkeys([*fact_set.missing_items, *missing]))
    fact_set.missing_items = merged_missing

    board = build_fact_board(narrative=None, fact_set=fact_set.model_copy(deep=True), jurisdiction=jurisdiction)  # type: ignore[arg-type]
    board.to_verify_items = list(dict.fromkeys([*board.to_verify_items, *missing]))

    return CaseSummary(
        scenario_id=defn.scenario_id,
        jurisdiction=jurisdiction,  # type: ignore[arg-type]
        narrative=narrative,
        ask_prompt=defn.ask_prompt,
        fact_set=fact_set,
        fact_board=board,
        to_verify_items=board.to_verify_items,
        missing_items=missing,
        ai_extracted=False,
        demo_note="规则聚合：分句分类 + 词表抽取，无 LLM 参与；事实未经用户确认，均为待确认/待核实。",
    )


def validate_submit(
    req: QuestionnaireSubmitRequest,
) -> tuple[QuestionnaireSubmitResponse, list[QuestionnaireIssue] | None]:
    """提交校验（路由层调用）。

    返回 (response, issues)；issues 非 None 时路由应发 422（response.issues 已填充）。
    未知场景/未开放法域由调用方以 KeyError 处理（404）。
    """
    defn = _definition(req.scenario_id, req.jurisdiction)
    issues = _validate_step(defn, req.steps, whole=req.submit_all)
    step_ids = {s.step_id for s in defn.steps}
    # 未知步骤引用 → 422 定位错误（指明哪一步）
    unknown = [a.step_id for a in req.steps if a.step_id not in step_ids]
    if unknown:
        issues = [
            QuestionnaireIssue(
                step_id=u,
                field_id="",
                code="unknown_step",
                message=f"未知步骤 {u}（该场景仅有 {'/'.join(step_ids)}）",
            )
            for u in unknown
        ] + issues
    if issues:
        resp = QuestionnaireSubmitResponse(
            valid=False,
            completed_steps=[s.step_id for s in defn.steps if s.step_id not in {i.step_id for i in issues}],
            total_steps=len(defn.steps),
            issues=issues,
        )
        return resp, issues

    next_id = ""
    if not req.submit_all:
        # 单步：给出下一步骤
        submitted = {a.step_id for a in req.steps}
        ordered = [s.step_id for s in defn.steps]
        for i, sid in enumerate(ordered):
            if sid in submitted and i + 1 < len(ordered):
                next_id = ordered[i + 1]
                break
    summary = _aggregate_summary(defn, req.steps, req.jurisdiction)
    resp = QuestionnaireSubmitResponse(
        valid=True,
        completed_steps=[a.step_id for a in req.steps],
        total_steps=len(defn.steps),
        next_step_id=next_id,
        issues=[],
        summary=summary if req.submit_all else None,
    )
    return resp, None


def scan_submit_texts(req: QuestionnaireSubmitRequest) -> str | None:
    """提交载荷注入扫描（路由 400 守卫）。命中返回 detail，否则 None。"""
    defn = _definition(req.scenario_id, req.jurisdiction)
    return _scan_texts(_collect_text_values(defn, req.steps))


def scan_summary_texts(req: QuestionnaireSummaryRequest) -> str | None:
    defn = _definition(req.scenario_id, req.jurisdiction)
    return _scan_texts(_collect_text_values(defn, req.steps))


def build_summary(req: QuestionnaireSummaryRequest) -> CaseSummary:
    """案情摘要生成（独立接口）：基于已答输出 narrative / fact_set / 待核实项。

    校验口径与 submit 一致：必填缺失不阻断摘要（缺项进 to_verify_items，不脑补）；
    返回的摘要可直接投事实板与意见书（fact_set/fact_board 入口）。
    """
    defn = _definition(req.scenario_id, req.jurisdiction)
    return _aggregate_summary(defn, req.steps, req.jurisdiction)
