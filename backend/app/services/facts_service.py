"""P0-2 案件事实结构化。

从案情叙述中抽取四类事实：
- confirmed（已确认）：叙述者以确定口吻陈述的既成事实
- to_verify（待核实）：带不确定表述、需要证据补强的事实
- assumption（假设）：条件句/假定情形
- claim（主张）：诉求、索赔要求、主张的法律结论

并抽取时间表达，生成时间线卡片（无法确定时间的排最后）。

P0 用规则抽取（无 LLM 也能跑，确定性、可测试）；P1 可换 LLM 抽取器，
输出结构不变。规则只做"分句 + 分类 + 抽时间"，绝不生成新内容。
"""

import re

from app.models.schemas import Fact, FactSet, FactType, TimelineCard

# ---- 分类规则（按优先级从上到下匹配，先命中先归类）----
# 顺序很重要：条件句往往也带"主张"字样，assumption 必须排在 claim 前面
_RULES: list[tuple[FactType, re.Pattern]] = [
    # 假设：条件/假定情形
    ("assumption", re.compile(r"如果|假如|假设|万一|要是|若是|假定|倘若|如.*则")),
    # 待核实：不确定、传闻、待确认
    ("to_verify", re.compile(r"不清楚|不确定|待核实|待确认|据说|听说|好像|大概|也许|记不清|无法确认|疑似|可能需要核实|没证据|没有.*证据|缺")),
    # 主张：诉求、索赔、要求承担责任
    ("claim", re.compile(r"主张|索赔|要求.{0,8}(支付|赔|承担|解除|履行|补偿|给付|返还)|请求.{0,8}(支付|承担)|告他|起诉|申请仲裁|应当赔|应该赔|必须赔|我方认为|我认为")),
    # 已确认：完成体/确定性陈述
    ("confirmed", re.compile(r"已[经于]|了[。？！，]|签订|签署|支付|交付|收到|入职|离职|辞退|解除|转账|打款|开具|实际|确实|当时|至今|一直")),
]

# ---- 时间表达抽取 ----
_DATE_PATTERNS: list[tuple[re.Pattern, str]] = [
    # 2024年3月15日 / 2024年3月 → 年-月[-日]
    (
        re.compile(r"(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})?日?"),
        "abs",
    ),
    # 2024-03-15 / 2024/3/15
    (
        re.compile(r"(\d{4})[-/](\d{1,2})[-/](\d{1,2})"),
        "abs",
    ),
    # 3月15日（无年份，按当年近似）
    (re.compile(r"(?<!\d)(\d{1,2})月\s*(\d{1,2})日"), "month-day"),
    # 相对时间
    (re.compile(r"前年"), "rel:-2y"),
    (re.compile(r"去年|上一年"), "rel:-1y"),
    (re.compile(r"今年|本年"), "rel:0y"),
    (re.compile(r"上上个月"), "rel:-2m"),
    (re.compile(r"上个月"), "rel:-1m"),
    (re.compile(r"本月|这个月"), "rel:0m"),
    (re.compile(r"上周"), "rel:-1w"),
    (re.compile(r"最近"), "rel:recent"),
    (re.compile(r"至今|目前"), "rel:now"),
]

_SENT_SPLIT = re.compile(r"[。！？；\n]+")

# ---- 当事人 / 证据材料 词表（只做词面抽取，不生成新内容）----
_PARTY_RE = re.compile(
    r"(用人单位|用工单位|用人单位|发包方|承包方|出租人|承租人|出卖人|买受人|"
    r"劳动者|员工|职工|雇员|雇主|受害人|侵权人|"
    r"原告|被告|申请人|被申请人|"
    r"甲方|乙方|公司|单位|企业|工厂|店家|商家|平台|"
    r"房东|租客|卖方|买方|医院|保险公司|学校|培训机构)"
)

_EVIDENCE_RE = re.compile(
    r"(书面劳动合同|劳动合同|工伤认定书|事故认定书|解除通知书|辞退通知|"
    r"鉴定意见|证人证言|工资流水|银行流水|转账记录|考勤记录|打卡记录|社保记录|"
    r"医疗费票据|诊断证明|病历|报警记录|送达回执|验收单|交货单|送货单|"
    r"借条|欠条|收据|发票|工资条|聊天记录|微信记录|工作证|工牌|"
    r"录音|录像|视频|照片|书证|物证|票据|证人|合同|协议|短信)"
)


def _extract_unique(pattern: re.Pattern, text: str) -> list[str]:
    """按出现顺序去重抽取词面命中项。"""
    seen: list[str] = []
    for m in pattern.finditer(text):
        term = m.group(1)
        if term not in seen:
            seen.append(term)
    return seen


def _extract_disputed_focus(facts: list[Fact]) -> list[str]:
    """争议焦点：取「主张」类事实（诉求/争点）原文，不改写、不脑补。"""
    return [f.text for f in facts if f.fact_type == "claim"]


def _derive_missing_items(fact_set: FactSet) -> list[str]:
    """待核实事项（缺项）：事实不足处显式列出，绝不脑补补齐。"""
    gaps: list[str] = []
    if not fact_set.parties:
        gaps.append("当事人信息未在案情中体现（需补充当事人身份/名称）")
    if not fact_set.evidence_materials:
        gaps.append("案情未提及证据材料（需补充证据清单及原件）")
    if not fact_set.disputed_focus:
        gaps.append("争议焦点/诉求不明确（需补充具体诉求）")
    if not any(c.sort_key != "9999-99-99" for c in fact_set.timeline):
        gaps.append("关键时间点（发生时间/主张时间）待核实")
    if fact_set.counts.get("confirmed", 0) == 0:
        gaps.append("缺乏已确认事实，全部结论均需先固定证据")
    return gaps


def enrich_fact_set(fact_set: FactSet) -> FactSet:
    """补齐事实认定所需的抽取字段（当事人/争议焦点/证据材料/待核实事项）。

    仅在字段为空时做词面抽取；不修改已有 facts / timeline / counts。
    """
    blob = " ".join(f.text for f in fact_set.facts) + " " + " ".join(
        c.event_text for c in fact_set.timeline
    )
    if not fact_set.parties:
        fact_set.parties = _extract_unique(_PARTY_RE, blob)
    if not fact_set.evidence_materials:
        fact_set.evidence_materials = _extract_unique(_EVIDENCE_RE, blob)
    if not fact_set.disputed_focus:
        fact_set.disputed_focus = _extract_disputed_focus(fact_set.facts)
    if not fact_set.missing_items:
        fact_set.missing_items = _derive_missing_items(fact_set)
    return fact_set

# 相对时间 → 排序键（粗粒度，仅用于时间线排序）
_REL_SORT = {
    "rel:-2y": "0002-01-01",
    "rel:-1y": "0001-01-01",
    "rel:0y": "0000-02-01",
    "rel:-2m": "0000-04-01",
    "rel:-1m": "0000-05-01",
    "rel:0m": "0000-06-01",
    "rel:-1w": "0000-07-01",
    "rel:recent": "0000-08-01",
    "rel:now": "0000-09-01",
}


def _classify(sentence: str) -> FactType:
    """按规则给句子分到四类事实之一；默认归待核实（保守：没把握的不进已确认）。"""
    for fact_type, pattern in _RULES:
        if pattern.search(sentence):
            return fact_type
    return "to_verify"


def _extract_date(sentence: str) -> tuple[str | None, str]:
    """抽取时间表达，返回 (展示标签, 排序键)。抽不到 → (None, 末尾排位)。"""
    for pattern, kind in _DATE_PATTERNS:
        m = pattern.search(sentence)
        if not m:
            continue
        if kind == "abs":
            year = m.group(1)
            month = m.group(2).zfill(2)
            day = m.group(3).zfill(2) if m.lastindex and m.lastindex >= 3 and m.group(3) else "01"
            return f"{year}-{month}-{day}", f"{year}-{month}-{day}"
        if kind == "month-day":
            month = m.group(1).zfill(2)
            day = m.group(2).zfill(2)
            return f"{month}月{day}日（当年）", f"0001-{month}-{day}"
        # 相对时间
        label_map = {
            "rel:-2y": "前年",
            "rel:-1y": "去年",
            "rel:0y": "今年",
            "rel:-2m": "上上个月",
            "rel:-1m": "上个月",
            "rel:0m": "本月",
            "rel:-1w": "上周",
            "rel:recent": "最近",
            "rel:now": "至今",
        }
        return label_map[kind], _REL_SORT[kind]
    return None, "9999-99-99"


def structure_facts(narrative: str) -> FactSet:
    """把案情叙述结构化为四类事实 + 时间线卡片。"""
    raw_sentences = [s.strip() for s in _SENT_SPLIT.split(narrative) if s.strip()]
    facts: list[Fact] = []
    for sent in raw_sentences:
        fact_type = _classify(sent)
        date_label, _ = _extract_date(sent)
        facts.append(Fact(text=sent, fact_type=fact_type, date_label=date_label))

    # 组装时间线：有时间的按时间正序，无时间的排最后保持原文顺序
    timeline: list[TimelineCard] = []
    for f in facts:
        _, sort_key = _extract_date(f.text)
        timeline.append(
            TimelineCard(
                date_label=f.date_label or "时间待查",
                sort_key=sort_key,
                event_text=f.text,
                fact_type=f.fact_type,
            )
        )
    timeline.sort(key=lambda c: c.sort_key)

    counts: dict[str, int] = {"confirmed": 0, "to_verify": 0, "assumption": 0, "claim": 0}
    for f in facts:
        counts[f.fact_type] += 1

    return enrich_fact_set(FactSet(facts=facts, timeline=timeline, counts=counts))
