import type {
  Citation,
  ConsultGraphResponse,
  FactBoard,
  FactSet,
  KgQueryResponse,
  LegalOpinionDocument,
  OpinionResponse,
} from "@/lib/api";

export const CITATION: Citation = {
  statute_id: "CN-MINFA-577",
  law_title: "中华人民共和国民法典",
  article_no: "第五百七十七条",
  text: "当事人一方不履行合同义务或者履行合同义务不符合约定的，应当承担继续履行、采取补救措施或者赔偿损失等违约责任。",
  gloss: "",
  jurisdiction: "CN",
  language: "zh",
  effective_status: "effective",
  effective_date: "2021-01-01",
  amended_history: ["2020-05-28 通过"],
  score: 0.9,
  source_url: "https://flk.npc.gov.cn/",
};

export const FACT_SET: FactSet = {
  facts: [
    { text: "公司拖欠三个月工资", fact_type: "confirmed", date_label: "2024-01" },
    { text: "打算离职并索赔", fact_type: "claim", date_label: null },
    { text: "如果协商不成", fact_type: "assumption", date_label: null },
    { text: "据说还有加班费争议", fact_type: "to_verify", date_label: null },
  ],
  timeline: [
    { date_label: "2024-01", sort_key: "2024-01", event_text: "公司拖欠三个月工资", fact_type: "confirmed" },
    { date_label: "待定", sort_key: "9999", event_text: "打算离职并索赔", fact_type: "claim" },
  ],
  counts: { confirmed: 1, to_verify: 1, assumption: 1, claim: 1 },
  parties: ["公司", "劳动者"],
  disputed_focus: ["打算离职并索赔"],
  evidence_materials: ["工资条", "考勤记录"],
  missing_items: ["关键时间点（发生时间/主张时间）待核实"],
};

export const OPINION: OpinionResponse = {
  sections: [
    { title: "一、事实认定", content: "公司拖欠工资事实初步成立。", citation_ids: [] },
    { title: "二、法律适用", content: "适用劳动合同法相关条文。", citation_ids: ["CN-MINFA-577"] },
  ],
  fact_set: FACT_SET,
  citations: [CITATION],
  risk_level: "medium",
  risk_reasons: ["证据完整性待核实"],
  nli: { status: "pass", score: 0.9, reason: "词面重叠达阈值" },
  mode: "template",
  disclaimers: ["不构成法律意见"],
};

/** 带完整五段结构化文档的意见书（供五段分栏面板测试）。 */
export const OPINION_DOC: OpinionResponse = {
  ...OPINION,
  sections: [
    { title: "一、事实认定", content: "（结构化）", citation_ids: [] },
    { title: "二、法律适用", content: "（结构化）", citation_ids: ["CN-MINFA-577"] },
    { title: "三、风险等级", content: "（结构化）", citation_ids: [] },
    { title: "四、行动建议", content: "（结构化）", citation_ids: [] },
    { title: "五、限制提示", content: "（结构化）", citation_ids: [] },
  ],
  document: {
    facts: {
      parties: ["公司", "劳动者"],
      timeline: FACT_SET.timeline,
      disputed_focus: ["公司拖欠三个月工资，要求支付二倍工资"],
      evidence_materials: ["工资条", "考勤记录"],
      confirmed_facts: ["公司拖欠三个月工资"],
      pending_facts: ["【待核实】据说还有加班费争议", "【假设】如果协商不成"],
      to_verify_items: ["关键时间点（发生时间/主张时间）待核实", "【待核实】据说还有加班费争议"],
    },
    law: {
      groups: [
        {
          jurisdiction: "CN",
          label: "中国",
          conclusions: [
            {
              conclusion: "可参照《中华人民共和国民法典 第五百七十七条》主张违约责任。",
              citation_ids: ["CN-MINFA-577"],
              insufficient: false,
            },
            {
              conclusion: "证据不足/未检索到适用依据",
              citation_ids: [],
              insufficient: true,
            },
          ],
          citation_items: [
            {
              citation_id: "CN-MINFA-577",
              law_title: "中华人民共和国民法典",
              article_no: "第五百七十七条",
              text: CITATION.text,
              jurisdiction: "CN",
              language: "zh",
              source_url: "https://flk.npc.gov.cn/",
              effective_status: "effective",
            },
          ],
        },
      ],
      conclusions: [
        {
          conclusion: "可参照《中华人民共和国民法典 第五百七十七条》主张违约责任。",
          citation_ids: ["CN-MINFA-577"],
          insufficient: false,
        },
        { conclusion: "证据不足/未检索到适用依据", citation_ids: [], insufficient: true },
      ],
      insufficient_notes: ["证据不足/未检索到适用依据：加班费部分未命中直接对应法条。"],
    },
    risk: {
      level: "medium",
      level_label: "中",
      reasons: ["存在待核实事实，证据基础需补强", "劳动争议需仲裁前置，仲裁时效通常为 1 年"],
      basis_facts: ["公司拖欠三个月工资"],
      basis_citations: ["CN-MINFA-577"],
    },
    actions: {
      steps: ["固定劳动关系证据：工资流水、考勤记录", "先向用人单位书面主张权利"],
      paths: [
        { path: "协商", steps: ["整理诉求与证据清单", "书面提出并保留送达凭证"], limitation_note: "无强制时效限制，但注意时效期间持续计算。" },
        { path: "调解", steps: ["向人民调解委员会申请调解"], limitation_note: "调解不中断时效计算。" },
        { path: "仲裁", steps: ["先申请劳动仲裁（前置程序）"], limitation_note: "劳动争议仲裁时效通常为 1 年。" },
        { path: "诉讼", steps: ["准备起诉状与证据目录"], limitation_note: "普通民事诉讼时效通常为 3 年。" },
      ],
      restriction:
        "本工具不提供刑事辩护策略、诉讼代理等需执业资质的服务；重大事项请咨询对应法域持证律师。",
    },
    limitations: {
      disclaimer:
        "本工具仅为法律信息研究与推演工具，输出不具备法律效力，不可用于真实诉讼，不构成法律意见，不提供需执业资质的服务，重大事项咨询对应法域持证律师。",
      assumptions: ["【假设】如果协商不成"],
      to_verify_items: ["【待核实】据说还有加班费争议"],
      info_boundaries: [
        "本意见书仅基于用户提供的案情描述与本工具法条库检索结果生成，未做外部事实调查。",
        "法条检索仅覆盖四法域官源（中国 flk.npc.gov.cn / 日本 laws.e-gov.go.jp / 韩国 law.go.kr / 新加坡 sso.agc.gov.sg），不接入 Westlaw、LexisNexis、北大法宝、威科先行等商业法律数据库。",
      ],
    },
    citation_items: [
      {
        citation_id: "CN-MINFA-577",
        law_title: "中华人民共和国民法典",
        article_no: "第五百七十七条",
        text: CITATION.text,
        jurisdiction: "CN",
        language: "zh",
        source_url: "https://flk.npc.gov.cn/",
        effective_status: "effective",
      },
    ],
    to_verify_items: ["【待核实】据说还有加班费争议"],
    disclaimer:
      "本工具仅为法律信息研究与推演工具，输出不具备法律效力，不可用于真实诉讼，不构成法律意见，不提供需执业资质的服务，重大事项咨询对应法域持证律师。",
    ai_generated: true,
    generation_mode: "demo_template",
    demo_note: "演示生成：未配置服务端 LLM（BYOK 亦未配置），本意见书由规则模板组装。",
  },
  to_verify_items: ["【待核实】据说还有加班费争议"],
  ai_generated: true,
  generation_mode: "demo_template",
  demo_note: "演示生成：未配置服务端 LLM（BYOK 亦未配置），本意见书由规则模板组装。",
};

/** 案件事实板 fixture：四分区 + 状态流转（与后端 build_fact_board 输出同形）。 */
export const FACT_BOARD: FactBoard = {
  jurisdiction: "CN",
  parties: [
    {
      party_id: "P1",
      name: "劳动者",
      role: "劳动者",
      relation: "劳动关系",
      source_text: "劳动者张某入职某公司，签订了书面劳动合同",
    },
    { party_id: "P2", name: "公司", role: "用人单位", relation: "劳动关系", source_text: "" },
  ],
  timeline: [
    {
      event_id: "T1",
      date_label: "2024-03-15",
      sort_key: "2024-03-15",
      time_known: true,
      event_text: "2024年3月15日，劳动者张某入职某公司，签订了书面劳动合同",
      source: "陈述",
      status: "confirmed",
      fact_type: "confirmed",
    },
    {
      event_id: "T2",
      date_label: "时间待查",
      sort_key: "9999-99-99",
      time_known: false,
      event_text: "公司拖欠张某三个月工资，我要求公司支付拖欠工资并索赔",
      source: "陈述",
      status: "pending",
      fact_type: "claim",
    },
    {
      event_id: "T3",
      date_label: "时间待查",
      sort_key: "9999-99-99",
      time_known: false,
      event_text: "张某手上有工资条和考勤记录",
      source: "待核实",
      status: "to_verify",
      fact_type: "to_verify",
    },
  ],
  disputed_focus: [
    {
      focus_id: "F1",
      focus: "公司拖欠张某三个月工资，我要求公司支付拖欠工资并索赔",
      related_event_ids: ["T2"],
      related_evidence_ids: [],
    },
  ],
  evidence_matrix: [
    {
      evidence_id: "E1",
      name: "工资条",
      evidence_type: "书证",
      proves_event_ids: ["T3"],
      direction: "待判断",
      status: "待核实",
      notes: "",
    },
    {
      evidence_id: "E2",
      name: "考勤记录",
      evidence_type: "电子数据",
      proves_event_ids: ["T3"],
      direction: "待判断",
      status: "待核实",
      notes: "",
    },
  ],
  to_verify_items: ["关键时间点（发生时间/主张时间）待核实"],
  counts: { pending: 1, confirmed: 1, to_verify: 1 },
  logs: [],
  ai_extracted: false,
  demo_note: "演示抽取：规则分句 + 词表匹配，无 LLM 参与；事实状态以用户确认为准。",
  disclaimer:
    "本工具仅为法律信息研究与推演工具，输出不具备法律效力，不可用于真实诉讼，不构成法律意见，不提供需执业资质的服务，重大事项咨询对应法域持证律师。",
};

/** 确认 T2 后的事实板（含留痕日志）——撤回按钮/操作记录测试用。 */
export const FACT_BOARD_CONFIRMED: FactBoard = {
  ...FACT_BOARD,
  timeline: FACT_BOARD.timeline.map((e) =>
    e.event_id === "T2" ? { ...e, status: "confirmed" as const } : e
  ),
  counts: { pending: 0, confirmed: 2, to_verify: 1 },
  logs: [
    {
      ts: "2026-11-21T15:12:00+00:00",
      actor: "user",
      action: "confirm",
      target_id: "T2",
      target_text: "公司拖欠张某三个月工资，我要求公司支付拖欠工资并索赔",
      basis: "当事人陈述：公司拖欠三个月工资（另见工资条 E1）",
      note: "",
    },
  ],
};

export const KG_RESULT: KgQueryResponse = {  question: "违约责任",
  matched_node: { id: "c:breach", node_type: "concept", name: "违约责任" },
  paths: [
    {
      nodes: [
        { id: "c:breach", node_type: "concept", name: "违约责任" },
        { id: "s:CN-MINFA-577", node_type: "statute", name: "民法典 第五百七十七条" },
      ],
      relations: ["依据条文"],
    },
    {
      nodes: [
        { id: "s:CN-MINFA-577", node_type: "statute", name: "民法典 第五百七十七条" },
        { id: "s:JP-MIN-415", node_type: "statute", name: "民法 第四百十五条" },
      ],
      relations: ["ANALOGOUS_TO"],
    },
    {
      nodes: [
        { id: "c:breach", node_type: "concept", name: "违约责任" },
        { id: "e:act", node_type: "element", name: "违约行为" },
      ],
      relations: ["构成要件"],
    },
  ],
  answer: "【违约责任】知识图谱展开（3 条关系路径）：\n· 构成要件：违约行为",
  statute_ids: ["CN-MINFA-577", "JP-MIN-415"],
  related_cases: [
    "Chwee Kin Keong v Digilandmall.com Pte Ltd [2005] SGCA 2; [2005] 1 SLR(R) 502  要旨：网上打印机标价错误，合同因单方错误（买家明知）无效。",
    "Quoine Pte Ltd v B2C2 Ltd [2020] SGCA(I) 2  要旨：确定性算法之间的交互可成立有约束力的合同。",
    "Spandeck Engineering (S) Pte Ltd v Defence Science & Technology Agency [2007] SGCA 37  要旨：过失侵权注意义务三步检验框架。",
  ],
  backend: "memory",
  disclaimer: "知识图谱为结构化概览，具体适用请核对法条原文；不构成法律意见。",
};

export const GRAPH_RESULT: ConsultGraphResponse = {
  status: "degraded",
  answer: "⚠️【引用支撑不足·已降级】结论与所引法条的蕴含关系校验未通过。",
  citations: [CITATION],
  facts: FACT_SET,
  nli: { status: "degraded", score: 0.1, reason: "词面重叠过低" },
  confidence: 0.4,
  trace: [
    "intake(ok)",
    "structure_facts(4 facts, 1 claims)",
    "retrieve(1 hits, top=0.350)",
    "generate_draft(server)",
    "nli_verify(degraded, 0.1)",
  ],
  adversarial_notes: null,
  answer_mode: "server",
  interrupted: true,
  thread_id: "consult-test123",
};

export const GRAPH_RESUMED: ConsultGraphResponse = {
  ...GRAPH_RESULT,
  status: "degraded",
  interrupted: false,
  trace: [...GRAPH_RESULT.trace, "human_confirm(approve)", "finalize(degraded, conf=0.4)"],
};

// ============ 程序路径指引（P0） ============

/** 程序路径指引：协商/调解/劳动仲裁（前置）/诉讼 + 推荐置顶 + 前置缺失 + 待核实 + 官源法条。 */
export const PROCEEDING: import("@/lib/api").RouteGuidance = {
  scenario_id: "employment",
  jurisdiction: "CN",
  routes: [
    {
      route_id: "R1",
      type: "协商",
      name: "与用人单位协商",
      prerequisites: [],
      conditions: ["明确欠薪金额与依据", "保留书面协商记录"],
      limitation_periods: [],
      materials: ["工资流水 / 考勤记录", "沟通记录"],
      tradeoffs: ["成本最低、最快", "自行进行，无需资质"],
      status: "available",
      citation_ids: [],
      note: "",
    },
    {
      route_id: "R2",
      type: "劳动仲裁",
      name: "劳动仲裁（法定前置）",
      prerequisites: ["劳动争议须先经劳动仲裁，不得直接起诉"],
      conditions: ["劳动关系成立", "诉求在仲裁时效内"],
      limitation_periods: [
        {
          period_type: "仲裁时效",
          duration: "1 年，自知权利被侵害之日起算",
          statute_ref: "劳动争议调解仲裁法 第二十七条",
          citation_id: "CN-LDZC-27",
          verified: true,
        },
      ],
      materials: ["仲裁申请书", "劳动合同 / 工资流水"],
      tradeoffs: ["仲裁可自助申请", "周期较长"],
      status: "available",
      citation_ids: ["CN-LDZC-27"],
      note: "劳动仲裁前置：诉讼须先完成仲裁。",
    },
    {
      route_id: "R3",
      type: "诉讼",
      name: "向人民法院起诉",
      prerequisites: ["劳动仲裁前置未完成时不可直接起诉"],
      conditions: ["对仲裁裁决不服或特殊情形", "有明确诉讼请求与管辖法院"],
      limitation_periods: [
        {
          period_type: "起诉期限",
          duration: "收到仲裁裁决书之日起 15 日内",
          statute_ref: "劳动争议调解仲裁法 第五十条",
          citation_id: "CN-LDZC-50",
          verified: true,
        },
      ],
      materials: ["起诉状", "仲裁裁决书 / 前置材料"],
      tradeoffs: ["对抗性强", "诉讼代理需执业资质"],
      status: "needs_verify",
      citation_ids: ["CN-LDZC-50"],
      note: "劳动争议仲裁前置：需先完成劳动仲裁。",
    },
  ],
  recommended: ["R1", "R2"],
  recommendation_reasons: {
    R1: "已确认基础事实，先以低成本协商。",
    R2: "已确认劳动争议事实，劳动仲裁为法定前置且可直接申请。",
  },
  blocked_prerequisites: ["劳动仲裁前置：尚未完成劳动仲裁，诉讼建议暂不可行"],
  to_verify_items: ["【待核实】据说还有加班费争议", "关键时间点（发生/主张）待核实"],
  citations: [
    {
      statute_id: "CN-MINFA-188",
      law_title: "中华人民共和国民法典",
      article_no: "第一百八十八条",
      text: "向人民法院请求保护民事权利的诉讼时效期间为三年。",
      gloss: "",
      jurisdiction: "CN",
      language: "zh",
      effective_status: "effective",
      effective_date: "2021-01-01",
      amended_history: [],
      score: 0.9,
      source_url: "https://flk.npc.gov.cn/",
    },
    {
      statute_id: "CN-LDZC-27",
      law_title: "中华人民共和国劳动争议调解仲裁法",
      article_no: "第二十七条",
      text: "劳动争议申请仲裁的时效期间为一年。仲裁时效期间从当事人知道或者应当知道其权利被侵害之日起计算。",
      gloss: "",
      jurisdiction: "CN",
      language: "zh",
      effective_status: "effective",
      effective_date: "2008-05-01",
      amended_history: [],
      score: 0.9,
      source_url: "https://flk.npc.gov.cn/",
    },
    {
      statute_id: "CN-LDZC-50",
      law_title: "中华人民共和国劳动争议调解仲裁法",
      article_no: "第五十条",
      text: "当事人对本法第四十七条规定以外的其他劳动争议案件的仲裁裁决不服的，可以自收到仲裁裁决书之日起十五日内向人民法院提起诉讼。",
      gloss: "",
      jurisdiction: "CN",
      language: "zh",
      effective_status: "effective",
      effective_date: "2008-05-01",
      amended_history: [],
      score: 0.9,
      source_url: "https://flk.npc.gov.cn/",
    },
  ],
  ai_extracted: false,
  demo_note: "程序路径指引由规则模板生成（未配置服务端 LLM），仅组织路径与官源法条引用。",
  disclaimer:
    "本工具仅为法律信息研究与推演工具，输出不具备法律效力，不可用于真实诉讼，不构成法律意见，不提供需执业资质的服务，重大事项咨询对应法域持证律师。",
};
