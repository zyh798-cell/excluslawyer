"""Pydantic 领域模型。

数据层设计原则：每条法条记录固定携带 jurisdiction / language / 时效字段，
多法域（中/日/韩/新）只是数据差异，不改代码结构。
"""

from typing import Literal, Optional

from pydantic import BaseModel, Field, model_validator

Jurisdiction = Literal["CN", "JP", "KR", "SG", "OTHER"]
EffectiveStatus = Literal["effective", "amended", "repealed", "unknown"]


class Statute(BaseModel):
    """一条成文法条（或判例要旨）。"""

    id: str = Field(..., description="全局唯一 ID，如 CN-MINFA-465")
    jurisdiction: Jurisdiction = "CN"
    language: str = "zh"  # 原文语言：zh / ja / ko / en
    law_title: str = Field(..., description="法律名称，如《中华人民共和国民法典》")
    law_level: str = Field(
        default="法律",
        description="效力位阶：宪法/法律/行政法规/司法解释/判例",
    )
    article_no: str = Field(..., description="条文号，如 '第五百七十七条'")
    text: str = Field(..., description="法条原文（保留当地语言）")
    gloss: str = Field(default="", description="中文释义（非中文法域用）")
    effective_date: Optional[str] = None  # 生效日期 ISO
    expiry_date: Optional[str] = None  # 失效日期 ISO
    amended_history: list[str] = Field(
        default_factory=list, description="修订历史，如 ['2020-05-28 通过', '2021-01-01 施行']"
    )
    status: EffectiveStatus = "effective"
    source_url: str = Field(default="", description="官方法规源链接")
    topics: list[str] = Field(default_factory=list)
    revisions: list[dict] = Field(
        default_factory=list,
        description="版本沿革 diff：[{date, version, change_summary, old_excerpt, new_excerpt}]",
    )


class Citation(BaseModel):
    """回答中挂载的一条引用（带时效状态）。"""

    statute_id: str
    law_title: str
    article_no: str
    text: str
    gloss: str = ""
    jurisdiction: Jurisdiction = "CN"
    language: str = "zh"
    effective_status: EffectiveStatus = "effective"
    effective_date: Optional[str] = None
    amended_history: list[str] = Field(default_factory=list)
    revisions: list[dict] = Field(
        default_factory=list, description="版本沿革 diff（时效追踪用）"
    )
    score: float = 0.0
    source_url: str = ""


class AskRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=4000)
    jurisdiction: Jurisdiction = "CN"
    language: str = "zh"
    top_k: int = 5
    # 双视角对抗（P0 先出单视角结论，adversarial=True 时附对方律师视角找漏洞）
    adversarial: bool = False


class RetrieveRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=4000)
    jurisdiction: Jurisdiction = "CN"
    language: str = "zh"
    top_k: int = 5


class NliResult(BaseModel):
    status: Literal["pass", "degraded", "unverified"]
    score: float = 0.0
    reason: str = ""


class AskResponse(BaseModel):
    answer: str
    citations: list[Citation]
    nli: NliResult
    confidence: float = 0.0
    mode: Literal["server", "extractive"] = "server"
    disclaimers: list[str] = [
        "本回答不构成法律意见，仅供参考；重大决策请咨询执业律师。",
        "法条时效状态以官方法规库最新版本为准。",
    ]


class RetrieveResponse(BaseModel):
    citations: list[Citation]
    context_pack: str = Field(
        default="", description="拼好的法条上下文（BYOK 前端拿它自己组 prompt 调 LLM）"
    )


class VerifyRequest(BaseModel):
    question: str = ""
    answer: str
    citations: list[Citation]


class FeedbackRequest(BaseModel):
    question: str = Field(..., max_length=4000)
    answer: str = Field(..., max_length=12000)
    verdict: Literal["useful", "wrong", "outdated"]  # 有用 / 有误 / 引用过时
    note: str = Field(default="", max_length=1000)


# ============ P0-2 案件事实结构化 ============

FactType = Literal["confirmed", "to_verify", "assumption", "claim"]


class Fact(BaseModel):
    """一条结构化事实。"""

    text: str = Field(..., description="事实原文片段")
    fact_type: FactType = Field(
        ..., description="四分类：已确认/待核实/假设/主张"
    )
    date_label: Optional[str] = Field(
        default=None, description="从原文抽取的时间标签，如 '2024-03'、'去年'"
    )


class TimelineCard(BaseModel):
    """时间线卡片（按时间排序）。"""

    date_label: str
    sort_key: str = Field(
        default="9999-99-99", description="用于排序的近似日期，无法确定时间的排最后"
    )
    event_text: str
    fact_type: FactType


class FactSet(BaseModel):
    """案件事实结构化结果。"""

    facts: list[Fact]
    timeline: list[TimelineCard]
    counts: dict[str, int] = Field(
        default_factory=dict, description="各类型事实数量统计"
    )
    # ---- 五段式意见书「事实认定」所需抽取项（规则抽取，缺项不脑补）----
    parties: list[str] = Field(
        default_factory=list, description="当事人（从案情抽取的主体称谓）"
    )
    disputed_focus: list[str] = Field(
        default_factory=list, description="争议焦点（诉求/争点）"
    )
    evidence_materials: list[str] = Field(
        default_factory=list, description="证据材料（案情中提及的证据种类）"
    )
    missing_items: list[str] = Field(
        default_factory=list, description="待核实事项（事实缺项，不脑补）"
    )


# ============ P0-3 五段式法律意见书 ============

# 固定免责口径（全站一致；不可改写、不可省略）
OPINION_DISCLAIMER = (
    "本工具仅为法律信息研究与推演工具，输出不具备法律效力，不可用于真实诉讼，"
    "不构成法律意见，不提供需执业资质的服务，重大事项咨询对应法域持证律师。"
)

# 四法域官源（严禁接入 Westlaw / LexisNexis / 北大法宝 / 威科先行等商业库）
OFFICIAL_SOURCES: dict[str, str] = {
    "CN": "https://flk.npc.gov.cn",
    "JP": "https://laws.e-gov.go.jp",
    "KR": "https://law.go.kr",
    "SG": "https://sso.agc.gov.sg",
}

JURISDICTION_LABELS: dict[str, str] = {
    "CN": "中国",
    "JP": "日本",
    "KR": "韩国",
    "SG": "新加坡",
    "OTHER": "其他",
}


# ============ P2-13 案件事实板（四分区 + 事实状态流转） ============

# 状态流转口径（与意见书事实分层对齐）：
#   pending（待确认/假设） --confirm(带依据)--> confirmed --retract--> pending
#   to_verify（待核实）    --confirm(带依据)--> confirmed
# 假设/待核实事实只能停留在 pending/to_verify，必须经用户确认操作才转 confirmed；
# confirmed 可撤回改回 pending；每次状态变更留操作记录（谁/何时/基于哪条陈述或证据）。
FactStatus = Literal["pending", "confirmed", "to_verify"]

# 事件信息来源（任务口径：陈述/证据/待核实）
FactSource = Literal["陈述", "证据", "待核实"]

# 证据状态 / 证明方向（任务口径枚举）
EvidenceStatus = Literal["已提交", "待补充", "待核实"]
EvidenceDirection = Literal["支持己方", "不利于己方", "中性", "待判断"]


class PartyNode(BaseModel):
    """当事人节点：姓名/称谓 + 角色（按法域词表适配）+ 相互关系 + 关联标注。"""

    party_id: str = Field(..., description="P1/P2…（板内稳定 ID）")
    name: str = Field(..., description="当事人姓名或称谓（原文词面，不脑补）")
    role: str = Field(default="", description="角色：劳动者/用人单位/消费者/商家/原告/被告等")
    relation: str = Field(
        default="", description="与对方当事人关系（劳动关系/租赁关系…，仅词表可判定时填写）"
    )
    source_text: str = Field(default="", description="关联标注：出处原文片段（可溯源）")


class FactBoardEvent(BaseModel):
    """时间线事件节点：含时间（或时间不明标注）、事实描述、来源、状态。"""

    event_id: str = Field(..., description="T1/T2…（板内稳定 ID）")
    date_label: str = Field(default="时间待查", description="时间/区间标签（原文抽取）")
    sort_key: str = Field(
        default="9999-99-99", description="排序键（沿用 TimelineCard 口径，无法确定时间排最后）"
    )
    time_known: bool = Field(default=False, description="时间是否明确（不明确则显式标注）")
    event_text: str = Field(..., description="事实描述（原文片段，不改写）")
    source: FactSource = Field(default="陈述", description="信息来源：陈述/证据/待核实")
    status: FactStatus = Field(default="pending", description="流转状态")
    fact_type: FactType = Field(
        default="to_verify",
        description="原四分类语义（confirmed/to_verify/assumption/claim），保留不丢",
    )


class FocusNode(BaseModel):
    """争议焦点：归纳自「主张」类事实原文，关联事实节点与证据。"""

    focus_id: str = Field(..., description="F1/F2…（板内稳定 ID）")
    focus: str = Field(..., description="争议焦点（原文，不改写）")
    related_event_ids: list[str] = Field(
        default_factory=list, description="关联事实节点（时间线事件 ID）"
    )
    related_evidence_ids: list[str] = Field(
        default_factory=list, description="关联证据（证据 ID）"
    )


class EvidenceEntry(BaseModel):
    """证据矩阵条目：材料名称/类型、对应证明的事实、证明方向、状态、备注。"""

    evidence_id: str = Field(..., description="E1/E2…（板内稳定 ID）")
    name: str = Field(..., description="证据材料名称（原文词面）")
    evidence_type: str = Field(
        default="书证",
        description="书证/物证/视听资料/电子数据/证人证言/鉴定意见（词表映射）",
    )
    proves_event_ids: list[str] = Field(
        default_factory=list, description="对应证明的事实节点（事件 ID）"
    )
    direction: EvidenceDirection = Field(default="待判断", description="证明方向")
    status: EvidenceStatus = Field(default="待核实", description="证据状态")
    notes: str = Field(default="", description="备注")


class FactStatusLog(BaseModel):
    """状态变更操作记录：谁确认、何时、基于哪条陈述或证据。"""

    ts: str = Field(..., description="ISO 时间戳（服务端生成）")
    actor: str = Field(default="user", description="操作者（user/demo）")
    action: Literal["confirm", "retract"]
    target_id: str = Field(..., description="目标事实节点 ID")
    target_text: str = Field(default="", description="目标事实原文（留痕）")
    basis: str = Field(default="", description="基于哪条陈述或证据")
    note: str = Field(default="", description="补充备注")


class FactBoard(BaseModel):
    """案件事实板：四分区结构化事实（当事人关系/时间线/争议焦点/证据矩阵）。

    与意见书事实分层对齐：confirmed / pending / to_verify 由事件 status 投影出
    FactSet.confirmed_facts / pending_facts / to_verify_items 同一口径；
    只有 confirmed 事实能作为意见书法律适用与风险定级依据（投影映射保证）。
    """

    jurisdiction: Jurisdiction = "CN"
    parties: list[PartyNode] = Field(default_factory=list, description="一、当事人与关系")
    timeline: list[FactBoardEvent] = Field(default_factory=list, description="二、时间线事件")
    disputed_focus: list[FocusNode] = Field(default_factory=list, description="三、争议焦点")
    evidence_matrix: list[EvidenceEntry] = Field(default_factory=list, description="四、证据矩阵")
    to_verify_items: list[str] = Field(
        default_factory=list, description="事实缺项（不脑补，与 FactSet.missing_items 口径一致）"
    )
    counts: dict[str, int] = Field(
        default_factory=dict, description="状态统计：pending/confirmed/to_verify"
    )
    logs: list[FactStatusLog] = Field(
        default_factory=list, description="状态变更操作记录（会话内累积，由前端持有）"
    )
    ai_extracted: bool = Field(
        default=False, description="是否 LLM 参与抽取（规则抽取为 False，仍属 AI 辅助产出）"
    )
    demo_note: str = Field(default="", description="演示/降级标注（BYOK/LLM 未配置时填写）")
    disclaimer: str = Field(default=OPINION_DISCLAIMER, description="全站固定免责口径")


class FactBoardRequest(BaseModel):
    """事实板构建请求：narrative 与 fact_set 二选一（复用既有结构化入口）。"""

    narrative: Optional[str] = Field(
        default=None,
        max_length=8000,
        description="案情描述（不可信数据）；与 fact_set 二选一",
    )
    fact_set: Optional[FactSet] = Field(
        default=None, description="已结构化事实集合（咨询/意见书输出）；与 narrative 二选一"
    )
    jurisdiction: Jurisdiction = "CN"

    @model_validator(mode="after")
    def _require_narrative_or_fact_set(self) -> "FactBoardRequest":
        if not (self.narrative and self.narrative.strip()) and self.fact_set is None:
            raise ValueError("narrative 与 fact_set 至少提供一个")
        return self


class FactTransitionRequest(BaseModel):
    """单条事实状态流转请求（板数据由前端整体传入，后端无状态校验）。"""

    board: FactBoard
    target_id: str = Field(..., description="目标事实节点（时间线事件 ID）")
    action: Literal["confirm", "retract"]
    basis: str = Field(
        default="",
        max_length=800,
        description="基于哪条陈述或证据（confirm 必填，留痕）",
    )
    actor: str = Field(default="user", description="操作者（user/demo）")


class FactTransitionResponse(BaseModel):
    board: FactBoard = Field(..., description="流转后的事实板（含追加的操作记录）")
    log: FactStatusLog = Field(..., description="本次状态变更记录")


class EvidenceLinkRequest(BaseModel):
    """证据关联更新：证据 ↔ 事实节点 / 争议焦点绑定（可选状态/方向/备注更新）。"""

    board: FactBoard
    evidence_id: str
    proves_event_ids: list[str] = Field(default_factory=list, description="绑定的事实节点")
    focus_ids: list[str] = Field(default_factory=list, description="绑定的争议焦点")
    status: Optional[EvidenceStatus] = None
    direction: Optional[EvidenceDirection] = None
    notes: Optional[str] = Field(default=None, max_length=500)


class EvidenceLinkResponse(BaseModel):
    board: FactBoard = Field(..., description="更新后的事实板（双向关联已同步）")


# ============ 场景问卷后端接通（定义 / 提交校验 / 摘要聚合，后端无状态） ============
# 与前端场景入口（config/scenarios.ts 8 张卡片）一一对应，不新增脱离现有场景的问卷；
# CN/JP/KR 复用同一 base 定义（中性文案，不写死单一法域），SG 按普通法单独 overlay。
# 口径铁律：问卷作答全部属「当事人陈述」，未经确认不得进 confirmed——
# confirmed 的唯一路径仍是 /api/facts/transition 的 confirm（必填依据）。

QuestionFieldType = Literal[
    "single_choice",  # 单选
    "multi_choice",   # 多选
    "short_text",     # 短文本（含数字/日期自由描述类）
    "long_text",      # 长文本
    "date",           # 日期（YYYY-MM-DD 或 YYYY年M月D日，格式校验）
    "party_info",     # 当事人信息（结构化：姓名必填，角色/备注可选）
]


class QuestionnaireOption(BaseModel):
    value: str = Field(..., description="选项 ID（提交时以此为准）")
    label: str = Field(default="", description="显示文案（空=用 value）")


class PartyInfoEntry(BaseModel):
    """当事人条目（party_info 题型的作答值结构）。"""

    name: str = Field(..., description="当事人姓名/称谓（原文词面，不脑补）")
    role: str = Field(default="", description="角色（可选）")
    note: str = Field(default="", description="备注（可选）")


class QuestionnaireField(BaseModel):
    """一个问卷字段（含校验规则）。"""

    field_id: str = Field(..., description="字段 ID（与前端问卷 key 对齐）")
    label: str = Field(..., description="题目文案（中性，不写死单一法域）")
    type: QuestionFieldType = "short_text"
    required: bool = False
    options: list[QuestionnaireOption] = Field(default_factory=list, description="选择题选项")
    placeholder: str = ""
    hint: str = ""
    max_length: int = 500  # 文本上限（0=不限），仅文本类生效


class QuestionnaireStep(BaseModel):
    """问卷步骤（按主题分组，上一步/下一步按步骤推进）。"""

    step_id: str = Field(..., description="步骤编号（S1/S2…）")
    title: str
    description: str = ""
    fields: list[QuestionnaireField]


class QuestionnaireDefinition(BaseModel):
    scenario_id: str
    jurisdiction: Jurisdiction = "CN"
    base_of: str = Field(
        default="", description="overlay 说明：SG 定义基于 CN/JP/KR 共用 base 的差异层"
    )
    steps: list[QuestionnaireStep]
    ask_prompt: str = Field(default="", description="生成摘要时的诉求提示句（随场景配置）")


class StepAnswer(BaseModel):
    """某一步的作答（步骤 id + 各字段作答值）。

    作答值类型随题型：single_choice/short_text/long_text/date → str；
    multi_choice → list[str]；party_info → list[PartyInfoEntry]。
    可选字段未作答时键可省略（=未提供，进待核实，不脑补）。
    """

    step_id: str
    answers: dict[str, object] = Field(default_factory=dict)


class QuestionnaireIssue(BaseModel):
    """422 字段级错误：指明哪一步、哪一项。"""

    step_id: str
    field_id: str
    code: str = Field(
        ...,
        description="required/invalid_option/text_too_long/date_invalid/party_incomplete/unknown_step",
    )
    message: str


class QuestionnaireSubmitRequest(BaseModel):
    """回答提交：单步（submit_all=False，只校验已提交步骤）或整卷（True，全字段校验+聚合）。"""

    scenario_id: str
    jurisdiction: Jurisdiction = "CN"
    session_id: str = Field(default="", description="会话/场景标识（前端持有，后端无状态不存储）")
    steps: list[StepAnswer] = Field(default_factory=list)
    submit_all: bool = False


class CaseSummary(BaseModel):
    """案情摘要聚合：narrative + fact_set + 事实板投影 + 待核实项。

    可投影到 FactBoard，并作为意见书 fact_set / fact_board 输入（与既有事实分层口径对齐）：
    全部事实为当事人陈述（未确认）——confirmed 只能经 /api/facts/transition 确认产生。
    """

    scenario_id: str
    jurisdiction: Jurisdiction = "CN"
    narrative: str = Field(..., description="客观案情叙述（标签：值 拼接，不含用户诉求提示句）")
    ask_prompt: str = Field(
        default="", description="用户诉求提示句（独立字段，不进入 narrative / fact_set）"
    )
    fact_set: FactSet
    fact_board: FactBoard
    to_verify_items: list[str] = Field(
        default_factory=list, description="待核实事项（含问卷缺项，不脑补）"
    )
    missing_items: list[str] = Field(
        default_factory=list, description="未提供字段（可选字段未答 → 显式列出待核实）"
    )
    ai_extracted: bool = Field(default=False, description="规则聚合，无 LLM 参与")
    demo_note: str = ""
    disclaimer: str = Field(default=OPINION_DISCLAIMER, description="全站固定免责口径")


class QuestionnaireSubmitResponse(BaseModel):
    valid: bool = True
    completed_steps: list[str] = Field(default_factory=list)
    total_steps: int = 0
    next_step_id: str = Field(default="", description="下一步骤 ID（末步/整卷为空）")
    issues: list[QuestionnaireIssue] = Field(
        default_factory=list, description="校验失败时附带（同时返回 422 body）"
    )
    summary: Optional[CaseSummary] = Field(
        default=None, description="整卷通过校验时的聚合摘要（narrative + fact_set + fact_board 投影）"
    )


class QuestionnaireSummaryRequest(BaseModel):
    """案情摘要生成请求：基于已答步骤输出 narrative / fact_set / 待核实项。"""

    scenario_id: str
    jurisdiction: Jurisdiction = "CN"
    session_id: str = Field(default="")
    steps: list[StepAnswer] = Field(default_factory=list)


class OpinionSection(BaseModel):
    """意见书的一个段落。"""

    title: str = Field(..., description="如：一、事实认定")
    content: str
    citation_ids: list[str] = Field(
        default_factory=list, description="本段引用的 CIT-id 列表"
    )


# ---- 五段式结构化意见书（结论-引用逐条对应，法条原文/法域/官源链接）----


class OpinionCitationItem(BaseModel):
    """引用列表条目：法条原文 + 法域 + 官源出处链接。"""

    citation_id: str = Field(..., description="法条 ID，即 Citation.statute_id")
    law_title: str
    article_no: str
    text: str = Field(..., description="法条原文")
    jurisdiction: Jurisdiction
    language: str = "zh"
    source_url: str = Field(..., description="官源出处链接（四法域官源）")
    effective_status: EffectiveStatus = "unknown"


class OpinionConclusion(BaseModel):
    """法律适用段的一条结论：必须挂引用；无引用不得输出确定性结论。"""

    conclusion: str
    citation_ids: list[str] = Field(default_factory=list)
    insufficient: bool = Field(
        default=False,
        description="True=无检索依据，conclusion 固定为「证据不足/未检索到适用依据」",
    )


class JurisdictionGroup(BaseModel):
    """按法域归类的法律适用分组。"""

    jurisdiction: Jurisdiction
    label: str = Field(..., description="法域中文名：中国/日本/韩国/新加坡/其他")
    conclusions: list[OpinionConclusion] = Field(default_factory=list)
    citation_items: list[OpinionCitationItem] = Field(default_factory=list)


class OpinionFactsSection(BaseModel):
    """一、事实认定：严格区分已确认 / 假设或待核实（后者显式标注，不得混入已确认集合）。"""

    parties: list[str] = Field(default_factory=list, description="当事人")
    timeline: list[TimelineCard] = Field(default_factory=list, description="时间线")
    disputed_focus: list[str] = Field(default_factory=list, description="争议焦点")
    evidence_materials: list[str] = Field(
        default_factory=list, description="证据材料"
    )
    confirmed_facts: list[str] = Field(
        default_factory=list, description="已确认事实（仅此集合可作确定性判断依据）"
    )
    pending_facts: list[str] = Field(
        default_factory=list,
        description="假设或待核实事实（显式标注，不混入已确认集合）",
    )
    to_verify_items: list[str] = Field(
        default_factory=list, description="待核实事项（事实缺项）"
    )


class OpinionLawSection(BaseModel):
    """二、法律适用：按法域归类，结论与引用逐条对应。"""

    groups: list[JurisdictionGroup] = Field(
        default_factory=list, description="按中国/日本/韩国/新加坡归类"
    )
    conclusions: list[OpinionConclusion] = Field(
        default_factory=list, description="结论-引用逐条对应（扁平）"
    )
    insufficient_notes: list[str] = Field(
        default_factory=list, description="证据不足/未检索到适用依据项"
    )


class OpinionRiskSection(BaseModel):
    """三、风险等级：低/中/高三档 + 定级依据（只基于已确认事实与检索依据）。"""

    level: Literal["low", "medium", "high"] = "medium"
    level_label: str = Field(default="中", description="低 / 中 / 高")
    reasons: list[str] = Field(default_factory=list, description="定级依据")
    basis_facts: list[str] = Field(
        default_factory=list, description="依据的已确认事实"
    )
    basis_citations: list[str] = Field(
        default_factory=list, description="依据的法条 ID"
    )


class DisputePath(BaseModel):
    """一条争议解决路径（协商/调解/仲裁/诉讼）+ 时效提示。"""

    path: Literal["协商", "调解", "仲裁", "诉讼"]
    steps: list[str] = Field(default_factory=list)
    limitation_note: str = Field(default="", description="时效提示")


class OpinionActionSection(BaseModel):
    """四、行动建议：分步骤、可执行；区分协商/调解/仲裁/诉讼并提示时效。"""

    steps: list[str] = Field(default_factory=list, description="分步骤可执行建议")
    paths: list[DisputePath] = Field(
        default_factory=list, description="协商/调解/仲裁/诉讼路径及时效"
    )
    restriction: str = Field(
        default="本工具不提供刑事辩护策略、诉讼代理等需执业资质的服务。",
        description="资质边界提示",
    )


class OpinionLimitationSection(BaseModel):
    """五、限制提示：固定免责口径 + 本次假设 + 未核实事项 + 信息边界（常驻不可关闭）。"""

    disclaimer: str = Field(
        default=OPINION_DISCLAIMER, description="固定免责口径（全站一致）"
    )
    assumptions: list[str] = Field(
        default_factory=list, description="本次用到的假设"
    )
    to_verify_items: list[str] = Field(
        default_factory=list, description="未核实事项"
    )
    info_boundaries: list[str] = Field(
        default_factory=list, description="信息边界（检索范围/数据来源/不接入商业库）"
    )


class LegalOpinionDocument(BaseModel):
    """五段式法律意见书结构化文档（缺一不可，顺序固定）。"""

    facts: OpinionFactsSection
    law: OpinionLawSection
    risk: OpinionRiskSection
    actions: OpinionActionSection
    limitations: OpinionLimitationSection
    citation_items: list[OpinionCitationItem] = Field(
        default_factory=list, description="引用列表（法条原文/法域/官源链接）"
    )
    to_verify_items: list[str] = Field(
        default_factory=list, description="待核实事项（顶层归集）"
    )
    disclaimer: str = Field(
        default=OPINION_DISCLAIMER, description="免责声明（固定口径）"
    )
    ai_generated: bool = Field(
        default=True, description="AI 生成标注（口径红线：必须标注）"
    )
    generation_mode: Literal["server_llm", "demo_template"] = "demo_template"
    demo_note: str = Field(
        default="", description="演示生成标注（BYOK/LLM 未配置时填写）"
    )


class OpinionRequest(BaseModel):
    narrative: Optional[str] = Field(
        default=None,
        max_length=8000,
        description="案情描述（不可信数据）；与 fact_set/fact_board 至少提供一个",
    )
    fact_set: Optional[FactSet] = Field(
        default=None,
        description="案件事实集合（来自当前会话已结构化事实）；与 narrative/fact_board 至少提供一个",
    )
    fact_board: Optional[FactBoard] = Field(
        default=None,
        description="案件事实板（含用户确认状态）；优先于 fact_set——只有 confirmed "
        "状态的事实会投影为已确认依据（pending/to_verify 显式标注，不作为定级依据）",
    )
    jurisdiction: Jurisdiction = "CN"
    language: str = "zh"
    top_k: int = 5
    adversarial: bool = False  # True 时附加"对方律师视角"攻防推演段
    byok_configured: bool = Field(
        default=False,
        description="前端提示 BYOK 是否已配置（Key 只存浏览器，不经过后端）；仅用于演示标注",
    )

    @model_validator(mode="after")
    def _require_narrative_or_fact_set(self) -> "OpinionRequest":
        if (
            not (self.narrative and self.narrative.strip())
            and self.fact_set is None
            and self.fact_board is None
        ):
            raise ValueError("narrative、fact_set、fact_board 至少提供一个")
        return self


class OpinionResponse(BaseModel):
    sections: list[OpinionSection] = Field(
        description="五段式（对抗模式下六段）：事实认定/法律适用/风险等级/行动建议/限制提示[/对方律师视角]"
    )
    fact_set: FactSet
    citations: list[Citation]
    risk_level: Literal["high", "medium", "low"] = "medium"
    risk_reasons: list[str] = Field(default_factory=list)
    nli: NliResult
    mode: Literal["server", "template"] = "template"
    disclaimers: list[str] = [
        OPINION_DISCLAIMER,
        "法条时效状态以官方法规库最新版本为准。",
    ]
    # ---- 五段式结构化文档（新增，供前端五段分栏渲染）----
    document: Optional[LegalOpinionDocument] = Field(
        default=None, description="五段式结构化意见书文档"
    )
    to_verify_items: list[str] = Field(
        default_factory=list, description="待核实事项（顶层便捷字段）"
    )
    ai_generated: bool = True
    generation_mode: Literal["server_llm", "demo_template"] = "demo_template"
    demo_note: str = ""


# ============ P1-5 合同风险扫描 ============


class ContractClause(BaseModel):
    """合同条款 + 风险标注。"""

    index: int
    heading: str
    text: str
    risk_level: Literal["risky", "warn", "ok"] = Field(
        ..., description="risky=红 / warn=黄 / ok=绿"
    )
    risk_type: str = ""
    explanation: str = ""
    suggestion: str = ""
    citation_ids: list[str] = Field(default_factory=list)


class ContractScanRequest(BaseModel):
    text: str = Field(default="", max_length=50000, description="合同文本；与 pdf_base64 二选一")
    pdf_base64: str = Field(
        default="",
        max_length=14_000_000,
        description="PDF 的 base64 编码（可选）；上限约 14 MB 字符，防超大 base64 绕过请求体闸门",
    )
    jurisdiction: Jurisdiction = "CN"


class ContractScanResponse(BaseModel):
    clauses: list[ContractClause]
    summary: dict[str, int] = Field(
        default_factory=dict, description="{risky, warn, ok} 计数"
    )
    citations: list[Citation]
    disclaimers: list[str] = [
        "风险标注基于规则引擎，仅供参考，不构成法律意见；重大合同请务必由律师审核。",
    ]


# ============ P1-6 类案参考 ============


class CaseRecord(BaseModel):
    """脱敏裁判文书记录。"""

    id: str
    title: str
    cause: str = Field(..., description="案由")
    court: str = ""
    date: str = ""
    keywords: list[str] = Field(default_factory=list)
    facts_summary: str = ""
    result: Literal["支持", "部分支持", "驳回"] = "支持"
    amount_claimed: float = 0
    amount_supported: float = 0
    holding: str = Field(default="", description="裁判要旨")


class CaseSearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    cause: str = Field(default="", description="按案由过滤（可选）")
    top_k: int = 5


class CaseSearchResponse(BaseModel):
    cases: list[CaseRecord]
    result_distribution: dict[str, int] = Field(
        default_factory=dict, description="裁判结果分布：{支持, 部分支持, 驳回}"
    )
    support_rate: float = Field(
        default=0.0, description="（支持+部分支持）占全部匹配案件比例"
    )
    disclaimers: list[str] = [
        "类案仅供参考，个案事实差异可能导致裁判结果不同；不构成对本案结果的承诺。",
        "案例数据为脱敏示例样本，正式版接入官方裁判文书公开渠道。",
    ]


# ============ P1-7 法条时效追踪 ============


class StatuteRevision(BaseModel):
    date: str
    version: str
    change_summary: str
    old_excerpt: str = ""
    new_excerpt: str = ""


class StatuteTimeline(BaseModel):
    statute_id: str
    law_title: str
    article_no: str
    current_text: str
    status: EffectiveStatus
    effective_date: Optional[str] = None
    amended_history: list[str]
    revisions: list[StatuteRevision]
    advice: str = Field(
        default="", description="时效提示：如'引用的是旧版本，注意条文变化'"
    )


# ============ P2-9 模拟法庭 ============


class TrialTurn(BaseModel):
    role: Literal["user", "opponent", "judge"]
    round: int
    content: str


class TrialSession(BaseModel):
    id: str
    user_role: Literal["plaintiff", "defendant"] = "plaintiff"
    case_description: str = ""
    fact_set: FactSet
    citations: list[Citation] = Field(default_factory=list)
    round: int = 1
    turns: list[TrialTurn] = Field(default_factory=list)
    status: Literal["ongoing", "closed"] = "ongoing"


class TrialStartRequest(BaseModel):
    case_description: str = Field(..., min_length=1, max_length=8000)
    user_role: Literal["plaintiff", "defendant"] = "plaintiff"
    jurisdiction: Jurisdiction = "CN"


class TrialTurnRequest(BaseModel):
    session_id: str
    user_statement: str = Field(..., min_length=1, max_length=4000)


# ============ P2-10 法律知识图谱 ============


class KgNode(BaseModel):
    id: str
    node_type: str = Field(..., description="concept/element/duty/statute/period")
    name: str


class KgPath(BaseModel):
    nodes: list[KgNode]
    relations: list[str]


class KgQueryResponse(BaseModel):
    question: str
    matched_node: Optional[KgNode] = None
    paths: list[KgPath] = Field(default_factory=list)
    answer: str
    statute_ids: list[str] = Field(default_factory=list)
    related_cases: list[str] = Field(default_factory=list, description="关联判例（名称+引用+要旨）")
    backend: str = Field(default="memory", description="图后端：memory / neo4j")
    disclaimer: str = "知识图谱为结构化概览，具体适用请核对法条原文；不构成法律意见。"


# ============ P2-11 赔偿计算器 ============


class CalcRequest(BaseModel):
    calc_type: Literal[
        "economic_compensation",  # 经济补偿（劳动合同法47）
        "double_wage",  # 二倍工资（劳动合同法82）
        "personal_injury",  # 人身损害赔偿（民法典1179）
        "liquidated_damages",  # 违约金合理性参考（民法典585）
        "limitation_check",  # 诉讼时效判断（民法典188）
    ]
    params: dict = Field(default_factory=dict, description="计算参数，见各计算器说明")


class CalcItem(BaseModel):
    label: str
    amount: float | None = None
    note: str = ""


class CalcResponse(BaseModel):
    calc_type: str
    total: float | None = None
    items: list[CalcItem]
    formula: str
    basis: list[str] = Field(default_factory=list, description="法条依据（CIT-id）")
    caveats: list[str] = Field(default_factory=list)
    disclaimer: str = "计算结果为参考估算，不构成法律意见；个案以证据与裁判为准。"


# ============ P2-12 多法域对比 ============


class JurisdictionRule(BaseModel):
    jurisdiction: Jurisdiction
    jurisdiction_name: str
    rule_summary: str
    statute_ref: str = ""
    language: str = "zh"
    original_excerpt: str = ""
    gloss: str = ""


class CompareRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    jurisdictions: list[str] = Field(default_factory=lambda: ["CN", "JP", "KR", "SG"])


class CompareResponse(BaseModel):
    topic: str
    rows: list[JurisdictionRule]
    takeaway: str = ""
    disclaimer: str = (
        "跨法域对比为规则概要，各法域具体适用须以官方法源为准（CN: flk.npc.gov.cn / "
        "JP: e-Gov / KR: law.go.kr / SG: sso.agc.gov.sg）；不构成任何法域的法律意见。"
    )


# ============ LangGraph 咨询状态机 ============


class ConsultGraphRequest(BaseModel):
    """状态机执行请求（thread_id + resume_decision 用于中断恢复）。"""

    question: str = Field(..., min_length=1, max_length=4000)
    jurisdiction: Jurisdiction = "CN"
    language: str = "zh"
    top_k: int = 5
    adversarial: bool = False
    interrupt_on_degraded: bool = False  # NLI 降级时挂起等待人工裁决
    thread_id: str | None = None  # 恢复执行时传入上次的 thread_id
    resume_decision: str | None = None  # 人工裁决：approve / reject


class ConsultGraphResponse(BaseModel):
    status: Literal["refused", "insufficient_evidence", "degraded", "done"]
    answer: str
    citations: list[Citation] = Field(default_factory=list)
    facts: Optional[FactSet] = None
    nli: Optional[NliResult] = None
    confidence: float = 0.0
    trace: list[str] = Field(default_factory=list)
    adversarial_notes: Optional[str] = None
    answer_mode: Optional[str] = None
    interrupted: bool = False  # True=停在 human_confirm 等待 resume_decision
    thread_id: Optional[str] = None


# ============ P3 模拟法庭深化（庭审状态机） ============

TRIAL_DISCLAIMER = (
    "【仅法律推演，不具备法律效力，不可用于真实诉讼，请咨询执业律师】"
)

TrialPhase = Literal[
    "create_case",   # 案件创建
    "fix_facts",     # 事实固定
    "file_complaint",  # 提交诉状
    "evidence_review",  # 举证质证
    "debate",        # 法庭辩论
    "closing",       # 总结陈词
    "adjudicate",    # 模拟裁判
]


class TrialClaimInput(BaseModel):
    """诉状主张录入。"""

    text: str = Field(..., min_length=1, max_length=1000, description="主张内容")
    relief: str = Field(default="", max_length=300, description="诉求（金额/行为）")


class TrialEvidenceInput(BaseModel):
    """证据录入。"""

    title: str = Field(..., min_length=1, max_length=200)
    evidence_type: str = Field(default="书证", description="书证/物证/电子数据/证人证言/鉴定意见/当事人陈述/其他")
    description: str = Field(default="", max_length=2000)


class TrialClaim(BaseModel):
    """一项主张的审理状态（铁律 1：必挂现行法条，否则证据不足）。"""

    text: str
    relief: str = ""
    citations: list[Citation] = Field(default_factory=list)
    support: Literal["supported", "partial", "insufficient"] = "insufficient"
    holes: list[str] = Field(default_factory=list, description="对方律师视角漏洞（铁律 2）")
    risks: list[str] = Field(default_factory=list, description="法律风险点（检索支撑）")


class TrialComplaint(BaseModel):
    """诉状 + 双视角对抗结果。"""

    party: str = "原告"
    claims: list[TrialClaim] = Field(default_factory=list)
    opposition_summary: str = Field(default="", description="对方律师视角总述")
    citations: list[Citation] = Field(default_factory=list)
    grounded: bool = Field(default=True, description="是否至少一项主张有法条支撑")


class EvidenceReview(BaseModel):
    """举证质证结果：证据 → 法律要件匹配 + 证明力 + 瑕疵。"""

    title: str
    evidence_type: str = "书证"
    target_elements: list[str] = Field(default_factory=list, description="对应的法律要件")
    element_match: Literal["strong", "partial", "weak"] = "weak"
    probative_strength: Literal["strong", "medium", "weak"] = "weak"
    defects: list[str] = Field(default_factory=list, description="证据瑕疵")
    citations: list[Citation] = Field(default_factory=list)
    note: str = ""


class LimitationRisk(BaseModel):
    """时效计算器联动结果（铁律 3）。"""

    checked: bool = False
    risk_level: Literal["unknown", "safe", "warning", "expired"] = "unknown"
    summary: str = ""
    key_date: str = Field(default="", description="知道或应当知道权利受损之日")
    deadline: str = Field(default="", description="时效届满日")
    calc_items: list[CalcItem] = Field(default_factory=list)
    citations: list[Citation] = Field(default_factory=list)


class TrialEvent(BaseModel):
    """滚动庭审记录的一条事件。"""

    phase: str = ""
    kind: str = Field(default="info", description="trace/turn/evidence/limitation/verdict/info")
    role: str = Field(default="", description="user/opponent/judge/clerk/system")
    title: str = ""
    content: str = ""
    citation_ids: list[str] = Field(default_factory=list)


class TrialVerdictItem(BaseModel):
    """裁判结论逐条：支持/驳回理由 + 法条溯源。"""

    claim: str
    decision: Literal["支持", "部分支持", "驳回"] = "驳回"
    reasons: list[str] = Field(default_factory=list)
    citation_ids: list[str] = Field(default_factory=list)
    case_refs: list[str] = Field(default_factory=list, description="判例参考")
    cross_refs: list[str] = Field(default_factory=list, description="跨法域对照引用")


class TrialVerdict(BaseModel):
    """模拟裁判书（强制前置免责）。"""

    disclaimer: str = TRIAL_DISCLAIMER
    items: list[TrialVerdictItem] = Field(default_factory=list)
    overall: str = ""
    risk_notes: list[str] = Field(default_factory=list)
    citations: list[Citation] = Field(default_factory=list)
    case_refs: list[str] = Field(default_factory=list)
    cross_jurisdiction: list[JurisdictionRule] = Field(default_factory=list)
    nli: Optional[NliResult] = None


class TrialGraphStartRequest(BaseModel):
    """庭审状态机启动：案件 + 诉状主张 + 证据清单。"""

    case_description: str = Field(..., min_length=1, max_length=8000)
    user_role: Literal["plaintiff", "defendant"] = "plaintiff"
    jurisdiction: Jurisdiction = "CN"
    language: str = "zh"
    top_k: int = 5
    claims: list[TrialClaimInput] = Field(default_factory=list)
    evidences: list[TrialEvidenceInput] = Field(default_factory=list)
    interrupt_on_limitation: bool = Field(
        default=False, description="时效风险高时挂起人工确认（interrupt 恢复）"
    )
    session_id: str | None = Field(default=None, description="复用既有会话 ID（可选）")


class TrialGraphStepRequest(BaseModel):
    """庭审推进一步（中断恢复入口）。"""

    session_id: str
    statement: str | None = Field(default=None, max_length=4000, description="辩论发言（debate 阶段）")
    closing: str | None = Field(default=None, max_length=4000, description="总结陈词（closing 阶段）")
    decision: str | None = Field(default=None, description="人工确认：approve / reject")


class TrialGraphResponse(BaseModel):
    """庭审状态机响应（会话快照，可持久化恢复）。"""

    session_id: str
    phase: str = "create_case"
    status: Literal["refused", "insufficient_evidence", "awaiting_input", "done"] = "awaiting_input"
    pending: str = Field(default="", description="下一步待用户输入的提示（awaiting_input 时）")
    interrupted: bool = False
    case_description: str = ""
    user_role: str = "plaintiff"
    jurisdiction: str = "CN"
    trace: list[str] = Field(default_factory=list)
    facts: Optional[FactSet] = None
    complaint: Optional[TrialComplaint] = None
    evidence_reviews: list[EvidenceReview] = Field(default_factory=list)
    limitation: Optional[LimitationRisk] = None
    debate_turns: list[TrialTurn] = Field(default_factory=list)
    closing_text: str = ""
    verdict: Optional[TrialVerdict] = None
    events: list[TrialEvent] = Field(default_factory=list, description="滚动庭审记录")
    disclaimers: list[str] = Field(default_factory=lambda: [TRIAL_DISCLAIMER])


# ============ 程序路径指引（P0 普通人友好层：协商/调解/仲裁/诉讼） ============
# 复用 Citation / FactSet / FactBoard 既有构件，不另起事实或引用模型。
# 口径：路径推荐只基于已确认事实；pending/to_verify 事实仅作待核实线索；
# 时效结论必须挂现行有效官源法条（检索不到 → needs_verify，不编造期限）。


# 路径类型（中/日/韩复用同一套 schema，SG 按普通法单独配置；与 DisputePath 口径对齐并扩展）
RouteType = Literal["协商", "调解", "商事仲裁", "劳动仲裁", "诉讼", "其他"]
# 路径可行性：available 可走 / not_recommended 不推荐（有前置阻断）/ needs_verify 待核实
RouteStatus = Literal["available", "not_recommended", "needs_verify"]


class LimitationPeriod(BaseModel):
    """时效与期限条目（铁律 3：结论必挂现行有效法条，检索不到 → verified=False）。"""

    period_type: str = Field(..., description="期限类型：诉讼时效/仲裁时效/申请期限/除斥期间/上诉期限")
    duration: str = Field(..., description="时长与起算口径，如「3 年，自知道或应当知道权利被侵害之日起算」")
    statute_ref: str = Field(default="", description="对应法条引用文本，如「民法典第一百八十八条」")
    citation_id: Optional[str] = Field(
        default=None, description="挂官源法条的 Citation.statute_id；检索不到则为 None（needs_verify）"
    )
    verified: bool = Field(
        default=False, description="是否已挂上现行有效官源法条；False=证据不足/待核实，不得作为确定性结论"
    )


class ProceedingRoute(BaseModel):
    """一条程序路径（协商/调解/商事仲裁/劳动仲裁/诉讼/其他）+ 前置/时效/材料/权衡。"""

    route_id: str
    type: RouteType
    name: str = Field(..., description="路径名称，如「劳动仲裁（前置）」/「向人民法院起诉」")
    prerequisites: list[str] = Field(
        default_factory=list,
        description="前置条件与前置程序（劳动争议必须标注仲裁前置，不得跳过直接建议诉讼）",
    )
    conditions: list[str] = Field(
        default_factory=list, description="适用条件（基于已确认事实判断可走/不可走）"
    )
    limitation_periods: list[LimitationPeriod] = Field(
        default_factory=list, description="时效与期限（逐条挂法条引用，检索不到标 verified=False）"
    )
    materials: list[str] = Field(
        default_factory=list, description="通常需要的材料（仅作提示，不替代个案取证）"
    )
    tradeoffs: list[str] = Field(
        default_factory=list,
        description="成本/周期/对抗性提示（区分可自行协商调解 vs 需执业资质的代理辩护）",
    )
    status: RouteStatus = "available"
    citation_ids: list[str] = Field(
        default_factory=list, description="本路径关联法条（Citation.statute_id）"
    )
    note: str = Field(
        default="",
        description="不推荐/待核实的说明（为何不可行或还需确认什么）",
    )


class RouteGuidanceRequest(BaseModel):
    """路径指引请求：场景/法域 + fact_set 或 fact_board（至少一，board 优先）。

    后端无状态：事实板由前端持有、请求整体传入，案情不落服务端存储。
    """

    scenario_id: str
    jurisdiction: Jurisdiction = "CN"
    fact_set: Optional[FactSet] = Field(
        default=None, description="案件事实集合；与 fact_board 至少提供一个"
    )
    fact_board: Optional[FactBoard] = Field(
        default=None,
        description="案件事实板（含用户确认状态）；优先于 fact_set——只有 confirmed "
        "事实作为推荐依据，pending/to_verify 仅作待核实线索",
    )
    byok_configured: bool = Field(
        default=False, description="前端提示 BYOK 是否已配置；仅用于演示标注"
    )

    @model_validator(mode="after")
    def _require_fact_source(self) -> "RouteGuidanceRequest":
        if self.fact_set is None and self.fact_board is None:
            raise ValueError("fact_set、fact_board 至少提供一个")
        return self


class RouteGuidance(BaseModel):
    """程序路径指引输出：路径清单 + 推荐排序 + 缺失前置 + 待核实项 + 官源法条引用。

    - recommended 按推荐优先级排序（只基于已确认事实）；
    - pending/to_verify 事实进入 to_verify_items，绝不作为推荐依据；
    - 时效/期限结论挂 citation_ids（官源白名单），检索不到 → 对应 LimitationPeriod.verified=False。
    """

    scenario_id: str
    jurisdiction: Jurisdiction = "CN"
    routes: list[ProceedingRoute] = Field(default_factory=list, description="全部候选路径")
    recommended: list[str] = Field(
        default_factory=list, description="推荐路径 route_id，按推荐优先级排序（可走、有依据者在前）"
    )
    recommendation_reasons: dict[str, str] = Field(
        default_factory=dict, description="route_id → 推荐/排序理由（挂已确认事实与法条）"
    )
    blocked_prerequisites: list[str] = Field(
        default_factory=list,
        description="缺失的前置条件（如「劳动仲裁前置未完成」「缺乏有效仲裁协议」），需先满足",
    )
    to_verify_items: list[str] = Field(
        default_factory=list,
        description="待核实事实/缺失事实（pending/to_verify，仅作线索，不作推荐依据）",
    )
    citations: list[Citation] = Field(default_factory=list, description="官源法条引用（白名单四法域）")
    ai_extracted: bool = Field(default=False, description="规则生成，无 LLM 参与")
    demo_note: str = ""
    disclaimer: str = Field(default=OPINION_DISCLAIMER, description="全站固定免责口径（常驻不可关闭）")
