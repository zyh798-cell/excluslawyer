"""P2-13b 场景问卷定义注册表（后端 schema 侧，按 场景 × 法域 组织）。

设计约定（对齐任务口径）：
- 与前端场景入口（frontend/src/config/scenarios.ts 8 张卡片）一一对应，
  不新增脱离现有场景的问卷；
- CN / JP / KR 复用同一套 base 定义（中性文案，步骤与选项不写死单一法域）；
- SG（普通法系）按场景提供 overlay 差异层（base_of 标注），仅调整选项/文案
  以贴合普通法语境，不改变字段结构（与既有 schema 复用）；
- 题型支持：单选/多选/短文本/长文本/日期/当事人信息（party_info）——
  party_info 与 multi_choice 为已支持题型（本模块注册表未强制启用，
  任何场景可采纳；校验与聚合逻辑在 questionnaire_service 完整覆盖）；
- 校验规则（必填/选项合法/文本上限/日期格式/当事人字段完整）挂在字段上，
  422 字段级错误由 service 生成并指明「哪一步哪一项」。

本模块只产出「定义」，不产生事实——作答校验与摘要聚合在 questionnaire_service。
"""

from app.models.schemas import (
    Jurisdiction,
    QuestionnaireDefinition,
    QuestionnaireField,
    QuestionnaireOption,
    QuestionnaireStep,
)

# ---- 题型映射（前端 config/scenarios.ts 的 type → 后端 QuestionFieldType）----
# 前端：text / textarea / number / select / date
# 后端：short_text / long_text / short_text / single_choice / date
_FRONTEND_TYPE_MAP = {
    "text": "short_text",
    "number": "short_text",
    "textarea": "long_text",
    "select": "single_choice",
    "date": "date",
}

# 各场景开放的法域（CN/JP/KR 复用 base；SG 走普通法 overlay；other/study 全四法域）
_SCENARIO_OPEN: dict[str, list[str]] = {
    "rental": ["CN", "JP", "KR"],
    "employment": ["CN", "JP", "KR"],
    "consumer": ["CN", "JP", "KR"],
    "family": ["CN", "JP", "KR"],
    "accident": ["CN", "JP", "KR"],
    "debt": ["CN", "JP", "KR"],
    "study": ["CN", "JP", "KR", "SG"],
    "other": ["CN", "JP", "KR", "SG"],
}

# SG（普通法）overlay：对 base 定义做「选项文案贴合法域」的差异层。
# 结构：scenario_id -> {jurisdiction: {field_id: 覆盖字段部分}}。
# 仅改选项/文案，不改 required/type 结构（复用既有 schema）。
_SG_OVERLAYS: dict[str, dict[str, dict[str, dict]]] = {
    "study": {
        "SG": {
            "status": {
                "options": [
                    ("学生准证（Student's Pass）在境内", "学生准证（Student's Pass）在境内"),
                    ("工作准证在境内", "工作准证在境内"),
                    ("人在境外（准备申请）", "人在境外（准备申请）"),
                    ("其他", "其他"),
                ],
            },
            "matter": {
                "options": [
                    ("签证/准证申请或被拒（ICA）", "签证/准证申请或被拒（ICA）"),
                    ("准证期限续签", "准证期限续签"),
                    ("学费与住宿费纠纷（合同/消费者法）", "学费与住宿费纠纷（合同/消费者法）"),
                    ("学历学位认证", "学历学位认证"),
                    ("开除学籍/退学", "开除学籍/退学"),
                    ("其他", "其他"),
                ],
            },
        }
    },
    "other": {
        "SG": {
            # 普通法语境：诉求提示句强调判例 + 成文法（Consumer Protection / 合同一般法）
            "detail": {"hint": "用一两句话说明发生了什么、对方做了什么、你想要什么结果（SG 依合同/消费者法与判例推演）"},
        }
    },
}


def _f(
    field_id: str,
    label: str,
    ftype: str = "short_text",
    *,
    required: bool = False,
    options: list[tuple[str, str]] | None = None,
    placeholder: str = "",
    hint: str = "",
    max_length: int = 500,
) -> QuestionnaireField:
    """便捷构造字段。options 为 (value, label) 二元组列表。"""
    opt_list = [
        QuestionnaireOption(value=value, label=(label_ if label_ else value))
        for value, label_ in (options or [])
    ]
    return QuestionnaireField(
        field_id=field_id,
        label=label,
        type=ftype,  # type: ignore[arg-type]
        required=required,
        options=opt_list,
        placeholder=placeholder,
        hint=hint,
        max_length=max_length,
    )


# ============ 各场景 base 定义（中性文案，CN/JP/KR 复用） ============

def _build_rental() -> QuestionnaireDefinition:
    return QuestionnaireDefinition(
        scenario_id="rental",
        ask_prompt=(
            "请分析押金归属依据、房东扣押金有无法律依据、我能否要求返还并主张违约责任，"
            "并标注对应法条原文。"
        ),
        steps=[
            QuestionnaireStep(
                step_id="S1",
                title="基本情况",
                description="所在地点与租房方式",
                fields=[
                    _f("city", "城市", "short_text", required=True, placeholder="例如：杭州"),
                    _f(
                        "rentalType",
                        "租房类型",
                        "single_choice",
                        options=[
                            ("个人房东直租", "个人房东直租"),
                            ("中介", "中介"),
                            ("长租公寓", "长租公寓"),
                            ("短租", "短租"),
                        ],
                    ),
                ],
            ),
            QuestionnaireStep(
                step_id="S2",
                title="争议事项",
                description="你遇到的核心问题",
                fields=[
                    _f(
                        "dispute",
                        "争议事项",
                        "single_choice",
                        required=True,
                        options=[
                            ("押金不退", "押金不退"),
                            ("提前解约押金不退", "提前解约押金不退"),
                            ("租金纠纷", "租金纠纷"),
                            ("房屋维修与安全隐患", "房屋维修与安全隐患"),
                            ("其他", "其他"),
                        ],
                    ),
                ],
            ),
            QuestionnaireStep(
                step_id="S3",
                title="合同与金额",
                fields=[
                    _f(
                        "contract",
                        "是否签订书面合同",
                        "single_choice",
                        options=[
                            ("是，已签书面合同", "是，已签书面合同"),
                            ("否，仅口头约定", "否，仅口头约定"),
                            ("否，只有收据/转账记录", "否，只有收据/转账记录"),
                        ],
                    ),
                    _f("deposit", "押金金额（元）", "short_text", placeholder="例如：2000"),
                ],
            ),
            QuestionnaireStep(
                step_id="S4",
                title="沟通与证据",
                fields=[
                    _f(
                        "evidence",
                        "沟通与付款记录",
                        "long_text",
                        max_length=2000,
                        placeholder="例如：有微信聊天记录、转账凭证、房东短信催租记录……",
                        hint="写清有哪些书面材料，可直接影响举证质证结论",
                    ),
                ],
            ),
        ],
    )


def _build_employment() -> QuestionnaireDefinition:
    return QuestionnaireDefinition(
        scenario_id="employment",
        ask_prompt=(
            "请分析我的请求权基础（是否需劳动仲裁前置）、金额与计算方式、时效风险，"
            "以及下一步应准备的证据清单，并标注对应法条原文。"
        ),
        steps=[
            QuestionnaireStep(
                step_id="S1",
                title="劳动关系",
                fields=[
                    _f("hireDate", "入职时间", "short_text", required=True, placeholder="例如：2024年3月"),
                    _f(
                        "contractType",
                        "合同类型",
                        "single_choice",
                        required=True,
                        options=[
                            ("已签书面劳动合同", "已签书面劳动合同"),
                            ("未签书面劳动合同", "未签书面劳动合同"),
                            ("口头约定", "口头约定"),
                            ("劳务/承揽（非劳动关系）", "劳务/承揽（非劳动关系）"),
                        ],
                    ),
                ],
            ),
            QuestionnaireStep(
                step_id="S2",
                title="争议事项",
                fields=[
                    _f(
                        "dispute",
                        "争议事项",
                        "single_choice",
                        required=True,
                        options=[
                            ("拖欠工资", "拖欠工资"),
                            ("未签书面劳动合同二倍工资", "未签书面劳动合同二倍工资"),
                            ("加班费/未休年假", "加班费/未休年假"),
                            ("违法解除或违法裁员", "违法解除或违法裁员"),
                            ("社保未缴或未足额缴纳", "社保未缴或未足额缴纳"),
                            ("其他", "其他"),
                        ],
                    ),
                    _f(
                        "leaveReason",
                        "离职原因",
                        "single_choice",
                        options=[
                            ("主动辞职", "主动辞职"),
                            ("被辞退/解除", "被辞退/解除"),
                            ("协商解除", "协商解除"),
                            ("合同到期终止", "合同到期终止"),
                            ("仍在职（未离职）", "仍在职（未离职）"),
                        ],
                    ),
                ],
            ),
            QuestionnaireStep(
                step_id="S3",
                title="诉求与结算",
                fields=[
                    _f(
                        "claim",
                        "欠薪或补偿诉求",
                        "long_text",
                        max_length=2000,
                        placeholder="例如：要求支付 2025 年 1–3 月工资 1.5 万元及经济补偿……",
                    ),
                    _f(
                        "settlement",
                        "工资与离职证明结算情况",
                        "single_choice",
                        options=[
                            ("已全部结清", "已全部结清"),
                            ("部分未结", "部分未结"),
                            ("全部未结", "全部未结"),
                            ("未出具离职证明", "未出具离职证明"),
                        ],
                    ),
                ],
            ),
        ],
    )


def _build_consumer() -> QuestionnaireDefinition:
    return QuestionnaireDefinition(
        scenario_id="consumer",
        ask_prompt=(
            "请分析维权路径（协商/平台/行政处罚/诉讼）、对方可能的抗辩、时效与管辖要点，"
            "并标注对应法条原文。"
        ),
        steps=[
            QuestionnaireStep(
                step_id="S1",
                title="消费基本情况",
                fields=[
                    _f("item", "购买商品或服务", "short_text", required=True, placeholder="例如：某品牌净水器"),
                    _f(
                        "channel",
                        "商家类型",
                        "single_choice",
                        options=[
                            ("电商平台", "电商平台"),
                            ("实体店", "实体店"),
                            ("服务商（培训/装修/保洁等）", "服务商（培训/装修/保洁等）"),
                            ("预付卡/储值", "预付卡/储值"),
                            ("个人卖家", "个人卖家"),
                        ],
                    ),
                ],
            ),
            QuestionnaireStep(
                step_id="S2",
                title="争议与金额",
                fields=[
                    _f(
                        "dispute",
                        "争议类型",
                        "single_choice",
                        required=True,
                        options=[
                            ("质量问题", "质量问题"),
                            ("虚假宣传", "虚假宣传"),
                            ("退款/退费困难", "退款/退费困难"),
                            ("预付卡商家跑路", "预付卡商家跑路"),
                            ("价格欺诈", "价格欺诈"),
                            ("其他", "其他"),
                        ],
                    ),
                    _f("amount", "涉及金额（元）", "short_text", placeholder="例如：2999"),
                ],
            ),
            QuestionnaireStep(
                step_id="S3",
                title="投诉与诉求",
                fields=[
                    _f(
                        "complained",
                        "是否已投诉",
                        "single_choice",
                        options=[
                            ("未投诉", "未投诉"),
                            ("已向平台投诉", "已向平台投诉"),
                            ("已向 12315 投诉", "已向 12315 投诉"),
                            ("已提起诉讼", "已提起诉讼"),
                        ],
                    ),
                    _f(
                        "claim",
                        "你的诉求",
                        "long_text",
                        max_length=2000,
                        placeholder="例如：要求全额退款并赔偿延误损失……",
                    ),
                ],
            ),
        ],
    )


def _build_family() -> QuestionnaireDefinition:
    return QuestionnaireDefinition(
        scenario_id="family",
        ask_prompt=(
            "请分析相关制度与举证要点、可能的裁判结果区间、我应准备哪些材料，"
            "并标注对应法条原文。"
        ),
        steps=[
            QuestionnaireStep(
                step_id="S1",
                title="婚姻状况",
                fields=[
                    _f(
                        "status",
                        "婚姻状况",
                        "single_choice",
                        required=True,
                        options=[
                            ("已登记结婚", "已登记结婚"),
                            ("未登记（事实婚/同居）", "未登记（事实婚/同居）"),
                            ("已协议离婚", "已协议离婚"),
                            ("诉讼离婚中", "诉讼离婚中"),
                            ("分居中", "分居中"),
                        ],
                    ),
                ],
            ),
            QuestionnaireStep(
                step_id="S2",
                title="争议与时间",
                fields=[
                    _f(
                        "dispute",
                        "争议事项",
                        "single_choice",
                        required=True,
                        options=[
                            ("离婚及财产分割", "离婚及财产分割"),
                            ("子女抚养权", "子女抚养权"),
                            ("彩礼返还", "彩礼返还"),
                            ("夫妻共同债务", "夫妻共同债务"),
                            ("分居期间财产", "分居期间财产"),
                            ("其他", "其他"),
                        ],
                    ),
                    _f("timeline", "关键时间点", "short_text", placeholder="例如：2021年5月结婚，2023年8月生育"),
                ],
            ),
            QuestionnaireStep(
                step_id="S3",
                title="财产与诉求",
                fields=[
                    _f(
                        "property",
                        "是否涉及财产",
                        "single_choice",
                        options=[
                            ("有（房产/存款/股权等）", "有（房产/存款/股权等）"),
                            ("无财产争议", "无财产争议"),
                            ("不确定", "不确定"),
                        ],
                    ),
                    _f(
                        "claim",
                        "你的诉求",
                        "long_text",
                        max_length=2000,
                        placeholder="例如：要求分割夫妻共同财产并确定抚养权……",
                    ),
                ],
            ),
        ],
    )


def _build_accident() -> QuestionnaireDefinition:
    return QuestionnaireDefinition(
        scenario_id="accident",
        ask_prompt=(
            "请分析责任认定与赔偿范围（医疗费/误工费等）的法律依据、举证要点与时效，"
            "并标注对应法条原文。"
        ),
        steps=[
            QuestionnaireStep(
                step_id="S1",
                title="事故情况",
                fields=[
                    _f("date", "事故时间", "date", required=True, placeholder="例如：2024-05-01"),
                    _f(
                        "type",
                        "事故类型",
                        "single_choice",
                        required=True,
                        options=[
                            ("车辆之间碰撞", "车辆之间碰撞"),
                            ("行人被撞", "行人被撞"),
                            ("工伤事故（单位内）", "工伤事故（单位内）"),
                            ("其他", "其他"),
                        ],
                    ),
                ],
            ),
            QuestionnaireStep(
                step_id="S2",
                title="责任与伤情",
                fields=[
                    _f(
                        "liability",
                        "责任认定",
                        "single_choice",
                        options=[
                            ("已认定，对方全责", "已认定，对方全责"),
                            ("已认定，对方部分责任", "已认定，对方部分责任"),
                            ("已认定，我方全责", "已认定，我方全责"),
                            ("未出具事故认定书", "未出具事故认定书"),
                        ],
                    ),
                    _f(
                        "injury",
                        "伤情与治疗情况",
                        "long_text",
                        max_length=2000,
                        placeholder="例如：左腕骨折，住院 12 天，误工 3 个月……",
                    ),
                ],
            ),
            QuestionnaireStep(
                step_id="S3",
                title="诉求与保险",
                fields=[
                    _f(
                        "claim",
                        "赔偿诉求",
                        "long_text",
                        max_length=2000,
                        placeholder="例如：要求赔偿医疗费、误工费、护理费等共计……",
                    ),
                    _f(
                        "insurance",
                        "保险与理赔情况",
                        "single_choice",
                        options=[
                            ("已投保且已理赔", "已投保且已理赔"),
                            ("已投保未理赔", "已投保未理赔"),
                            ("未投保", "未投保"),
                            ("对方未投保/保险不足", "对方未投保/保险不足"),
                        ],
                    ),
                ],
            ),
        ],
    )


def _build_debt() -> QuestionnaireDefinition:
    return QuestionnaireDefinition(
        scenario_id="debt",
        ask_prompt=(
            "请分析请求权基础与证据是否充分、诉讼时效、管辖与保全建议，并标注对应法条原文。"
        ),
        steps=[
            QuestionnaireStep(
                step_id="S1",
                title="债权关系",
                fields=[
                    _f(
                        "relation",
                        "关系类型",
                        "single_choice",
                        required=True,
                        options=[
                            ("民间借贷", "民间借贷"),
                            ("买卖合同", "买卖合同"),
                            ("服务/承揽合同", "服务/承揽合同"),
                            ("保证/担保", "保证/担保"),
                            ("其他", "其他"),
                        ],
                    ),
                    _f("amount", "争议金额（元）", "short_text", required=True, placeholder="例如：50000"),
                ],
            ),
            QuestionnaireStep(
                step_id="S2",
                title="证据与期限",
                fields=[
                    _f(
                        "evidence",
                        "书面证据",
                        "single_choice",
                        required=True,
                        options=[
                            ("有借条/合同", "有借条/合同"),
                            ("只有转账记录", "只有转账记录"),
                            ("只有聊天记录", "只有聊天记录"),
                            ("无书面证据", "无书面证据"),
                        ],
                    ),
                    _f("dueDate", "约定还款时间", "short_text", placeholder="例如：2025年6月30日"),
                ],
            ),
            QuestionnaireStep(
                step_id="S3",
                title="对方态度与诉求",
                fields=[
                    _f(
                        "attitude",
                        "对方态度",
                        "single_choice",
                        options=[
                            ("承认欠款", "承认欠款"),
                            ("部分承认", "部分承认"),
                            ("否认", "否认"),
                            ("失联/拒接", "失联/拒接"),
                        ],
                    ),
                    _f(
                        "claim",
                        "你的诉求",
                        "long_text",
                        max_length=2000,
                        placeholder="例如：要求返还本金及约定利息……",
                    ),
                ],
            ),
        ],
    )


def _build_study() -> QuestionnaireDefinition:
    return QuestionnaireDefinition(
        scenario_id="study",
        ask_prompt=(
            "请分析所涉法域的规则要点、可申诉/救济路径与时间限制、应准备的材料，"
            "并标注对应法条或官方规则出处。"
        ),
        steps=[
            QuestionnaireStep(
                step_id="S1",
                title="事项与身份",
                fields=[
                    _f(
                        "matter",
                        "事项类型",
                        "single_choice",
                        required=True,
                        options=[
                            ("签证申请/被拒", "签证申请/被拒"),
                            ("居留资格续签", "居留资格续签"),
                            ("学费与住宿费纠纷", "学费与住宿费纠纷"),
                            ("学历学位认证", "学历学位认证"),
                            ("开除学籍/退学", "开除学籍/退学"),
                            ("其他", "其他"),
                        ],
                    ),
                    _f("school", "学校与专业", "short_text", placeholder="例如：某大学 研究生（计算机）"),
                ],
            ),
            QuestionnaireStep(
                step_id="S2",
                title="当前状态与时间",
                fields=[
                    _f(
                        "status",
                        "当前身份",
                        "single_choice",
                        options=[
                            ("学生签证在境内", "学生签证在境内"),
                            ("工作签证在境内", "工作签证在境内"),
                            ("人在境外（准备申请）", "人在境外（准备申请）"),
                            ("其他", "其他"),
                        ],
                    ),
                    _f("deadline", "关键时间节点", "short_text", placeholder="例如：签证 2025年8月1日到期"),
                ],
            ),
            QuestionnaireStep(
                step_id="S3",
                title="具体问题",
                fields=[
                    _f(
                        "detail",
                        "具体问题",
                        "long_text",
                        max_length=2000,
                        placeholder="例如：收到拒签信，理由为材料不足……",
                    ),
                ],
            ),
        ],
    )


def _build_other() -> QuestionnaireDefinition:
    return QuestionnaireDefinition(
        scenario_id="other",
        ask_prompt=(
            "请依据现行有效法条分析我的权利、对方可能的抗辩与可行主张，并标注对应法条原文。"
        ),
        steps=[
            QuestionnaireStep(
                step_id="S1",
                title="问题描述",
                fields=[
                    _f(
                        "detail",
                        "你想咨询的问题",
                        "long_text",
                        required=True,
                        max_length=4000,
                        placeholder="用一两句话说明发生了什么、对方做了什么、你想要什么结果……",
                    ),
                ],
            ),
        ],
    )


_BUILDERS: dict[str, object] = {
    "rental": _build_rental,
    "employment": _build_employment,
    "consumer": _build_consumer,
    "family": _build_family,
    "accident": _build_accident,
    "debt": _build_debt,
    "study": _build_study,
    "other": _build_other,
}


def available_scenarios(jurisdiction: str = "CN") -> list[str]:
    """某法域开放的场景 id 列表（未开放的法域-场景组合不返回）。"""
    return [sid for sid, js in _SCENARIO_OPEN.items() if jurisdiction in js]


def is_open(scenario_id: str, jurisdiction: str) -> bool:
    return jurisdiction in _SCENARIO_OPEN.get(scenario_id, [])


def get_definition(scenario_id: str, jurisdiction: str = "CN") -> QuestionnaireDefinition:
    """取某 场景×法域 的问卷定义（base + 法域 overlay）。

    未知场景/未开放法域组合抛 KeyError（由路由转 404/422）。
    """
    if scenario_id not in _BUILDERS:
        raise KeyError(f"未知场景: {scenario_id}")
    if not is_open(scenario_id, jurisdiction):
        raise KeyError(f"场景 {scenario_id} 在 {jurisdiction} 法域未开放")
    base = _BUILDERS[scenario_id]()  # 每次返回新实例，避免共享可变状态
    overlay = _SG_OVERLAYS.get(scenario_id, {}).get(jurisdiction)
    if overlay:
        base = _apply_overlay(base, overlay, jurisdiction)
    return base


def _apply_overlay(
    base: QuestionnaireDefinition, overlay: dict[str, dict[str, dict]], jurisdiction: str
) -> QuestionnaireDefinition:
    """把法域 overlay（字段级部分覆盖）套到 base 定义上，产出新定义。

    options 覆盖值以 (value, label) 二元组列表给出，统一构造为
    QuestionnaireOption（避免 dict 直接赋值绕过 Pydantic 校验）。
    """
    updated_steps: list[QuestionnaireStep] = []
    for step in base.steps:
        new_fields: list[QuestionnaireField] = []
        for field in step.fields:
            ov = overlay.get(field.field_id)
            if ov:
                merged = field.model_copy(deep=True)
                if "options" in ov:
                    merged.options = [
                        QuestionnaireOption(value=v, label=(lbl if lbl else v))
                        for v, lbl in ov["options"]
                    ]
                if "hint" in ov:
                    merged.hint = ov["hint"]
                if "placeholder" in ov:
                    merged.placeholder = ov["placeholder"]
                if "label" in ov:
                    merged.label = ov["label"]
                new_fields.append(merged)
            else:
                new_fields.append(field)
        updated_steps.append(step.model_copy(update={"fields": new_fields}))
    return base.model_copy(
        update={"jurisdiction": jurisdiction, "base_of": "CN", "steps": updated_steps}
    )


# 供定义接口自检：确认 8 场景全可构建（CN base）。
def selfcheck() -> dict[str, int]:
    return {sid: len(get_definition(sid, "CN").steps) for sid in _SCENARIO_OPEN}
