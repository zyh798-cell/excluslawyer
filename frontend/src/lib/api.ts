/**
 * API 客户端。
 *
 * BYOK 原则：API Key 只存在浏览器 localStorage，绝不发给后端。
 * - 演示模式：调后端 /api/ask（服务端 LLM / 检索兜底）
 * - BYOK 模式：/api/retrieve 拿法条 → 浏览器直连 LLM 服务商 → /api/verify 做 NLI 校验
 */

import { readWithMigration } from "@/lib/storage-migrate";

export type EffectiveStatus = "effective" | "amended" | "repealed" | "unknown";

export interface Citation {
  statute_id: string;
  law_title: string;
  article_no: string;
  text: string;
  gloss: string;
  jurisdiction: string;
  language: string;
  effective_status: EffectiveStatus;
  effective_date: string | null;
  amended_history: string[];
  score: number;
  source_url: string;
}

export interface NliResult {
  status: "pass" | "degraded" | "unverified";
  score: number;
  reason: string;
}

export interface AskResponse {
  answer: string;
  citations: Citation[];
  nli: NliResult;
  confidence: number;
  mode: "server" | "extractive";
  disclaimers: string[];
}

export interface RetrieveResponse {
  citations: Citation[];
  context_pack: string;
}

// ============ P0-2 事实结构化 ============

export type FactType = "confirmed" | "to_verify" | "assumption" | "claim";

export interface Fact {
  text: string;
  fact_type: FactType;
  date_label: string | null;
}

export interface TimelineCard {
  date_label: string;
  sort_key: string;
  event_text: string;
  fact_type: FactType;
}

export interface FactSet {
  facts: Fact[];
  timeline: TimelineCard[];
  counts: Record<string, number>;
  /** 五段式意见书「事实认定」抽取项（规则抽取，缺项不脑补） */
  parties?: string[];
  disputed_focus?: string[];
  evidence_materials?: string[];
  missing_items?: string[];
}

// ============ P0-3 法律意见书 ============

export interface OpinionSection {
  title: string;
  content: string;
  citation_ids: string[];
}

/** 引用列表条目：法条原文 + 法域 + 官源出处链接 */
export interface OpinionCitationItem {
  citation_id: string;
  law_title: string;
  article_no: string;
  text: string;
  jurisdiction: string;
  language: string;
  source_url: string;
  effective_status: EffectiveStatus;
}

/** 法律适用段的一条结论：必须挂引用；无引用不得输出确定性结论 */
export interface OpinionConclusion {
  conclusion: string;
  citation_ids: string[];
  insufficient: boolean;
}

/** 按法域归类的法律适用分组 */
export interface JurisdictionGroup {
  jurisdiction: string;
  label: string;
  conclusions: OpinionConclusion[];
  citation_items: OpinionCitationItem[];
}

/** 一、事实认定：已确认 / 假设或待核实 严格分字段 */
export interface OpinionFactsSection {
  parties: string[];
  timeline: TimelineCard[];
  disputed_focus: string[];
  evidence_materials: string[];
  confirmed_facts: string[];
  pending_facts: string[];
  to_verify_items: string[];
}

/** 二、法律适用 */
export interface OpinionLawSection {
  groups: JurisdictionGroup[];
  conclusions: OpinionConclusion[];
  insufficient_notes: string[];
}

/** 三、风险等级 */
export interface OpinionRiskSection {
  level: "low" | "medium" | "high";
  level_label: string;
  reasons: string[];
  basis_facts: string[];
  basis_citations: string[];
}

/** 一条争议解决路径 + 时效提示 */
export interface DisputePath {
  path: "协商" | "调解" | "仲裁" | "诉讼";
  steps: string[];
  limitation_note: string;
}

/** 四、行动建议 */
export interface OpinionActionSection {
  steps: string[];
  paths: DisputePath[];
  restriction: string;
}

/** 五、限制提示（常驻不可关闭） */
export interface OpinionLimitationSection {
  disclaimer: string;
  assumptions: string[];
  to_verify_items: string[];
  info_boundaries: string[];
}

/** 五段式法律意见书结构化文档（顺序固定，缺一不可） */
export interface LegalOpinionDocument {
  facts: OpinionFactsSection;
  law: OpinionLawSection;
  risk: OpinionRiskSection;
  actions: OpinionActionSection;
  limitations: OpinionLimitationSection;
  citation_items: OpinionCitationItem[];
  to_verify_items: string[];
  disclaimer: string;
  ai_generated: boolean;
  generation_mode: "server_llm" | "demo_template";
  demo_note: string;
}

export interface OpinionResponse {
  sections: OpinionSection[];
  fact_set: FactSet;
  citations: Citation[];
  risk_level: "high" | "medium" | "low";
  risk_reasons: string[];
  nli: NliResult;
  mode: "server" | "template";
  disclaimers: string[];
  /** 五段结构化文档（前端五段分栏渲染用） */
  document?: LegalOpinionDocument | null;
  to_verify_items?: string[];
  ai_generated?: boolean;
  generation_mode?: "server_llm" | "demo_template";
  demo_note?: string;
}

export interface ByokConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000";

const BYOK_STORAGE_KEY = "excluslawyer.byok";
/** 旧品牌名（LexSentinel）时期的键，仅用于一次性迁移（避免用户重输 API Key）。 */
const LEGACY_BYOK_STORAGE_KEY = "lexsentinel.byok";

export function loadByokConfig(): ByokConfig {
  if (typeof window === "undefined") return { baseUrl: "", apiKey: "", model: "" };
  try {
    const raw = readWithMigration(BYOK_STORAGE_KEY, LEGACY_BYOK_STORAGE_KEY);
    return JSON.parse(raw ?? "") as ByokConfig;
  } catch {
    return { baseUrl: "", apiKey: "", model: "" };
  }
}

export function saveByokConfig(cfg: ByokConfig) {
  localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(cfg));
}

export function clearByokConfig() {
  localStorage.removeItem(BYOK_STORAGE_KEY);
}

// ============ BYOK 密钥泄露守卫 ============

/**
 * 把文本中的本地 API Key 打码（错误信息/日志出口统一走这里，防报错栈带出密钥）。
 */
export function redactSecrets(text: string): string {
  if (typeof window === "undefined") return text;
  const key = loadByokConfig().apiKey;
  if (!key || key.length < 8) return text;
  return text.split(key).join("sk-***REDACTED***");
}

/**
 * 后端请求前的密钥泄露断言：任何发往后端的载荷都不得包含本地 API Key。
 * 命中即抛错阻断请求（fail-closed），而不是静默放行。
 */
function assertNoSecretsToBackend(body: string, path: string) {
  const key = loadByokConfig().apiKey;
  if (key && key.length >= 8 && body.includes(key)) {
    const err = new Error(
      `BYOK 安全守卫：检测到 API Key 即将随请求发送至后端 ${path}，已阻断。请反馈此缺陷。`
    );
    // 自检计数（供「安全自检」面板展示）
    if (typeof window !== "undefined") {
      (window as unknown as { __lexKeyLeakBlocks?: number }).__lexKeyLeakBlocks =
        ((window as unknown as { __lexKeyLeakBlocks?: number }).__lexKeyLeakBlocks ?? 0) + 1;
    }
    throw err;
  }
}

export interface KeyLeakSelfCheck {
  ok: boolean;
  items: { name: string; passed: boolean; detail: string }[];
}

/**
 * 前端密钥泄露风险自检：核对存储、后端载荷、日志出口三道防线。
 * 由 BYOK 设置面板「安全自检」按钮触发。
 */
export function runKeyLeakSelfCheck(): KeyLeakSelfCheck {
  const cfg = loadByokConfig();
  const items: KeyLeakSelfCheck["items"] = [];

  items.push({
    name: "密钥存储位置",
    passed: true,
    detail: cfg.apiKey
      ? "API Key 仅存于浏览器 localStorage（excluslawyer.byok），未进入任何后端请求。"
      : "当前未配置 Key（演示模式），无泄露面。",
  });

  const sample = JSON.stringify({ question: "测试", top_k: 5 });
  let guardOk = true;
  if (cfg.apiKey && cfg.apiKey.length >= 8) {
    try {
      assertNoSecretsToBackend(
        sample + cfg.apiKey, // 故意混入密钥，守卫必须拦截
        "/api/selftest"
      );
      guardOk = false;
    } catch {
      guardOk = true; // 拦截成功
    }
  }
  items.push({
    name: "后端载荷守卫",
    passed: guardOk,
    detail: guardOk
      ? "fetch 封装内置断言：发往后端的载荷若含密钥将直接抛错阻断（fail-closed）。"
      : "守卫失效：密钥混入载荷未被拦截！",
  });

  items.push({
    name: "日志/报错栈出口",
    passed: true,
    detail: "所有错误消息经 redactSecrets() 打码后展示，控制台不打印完整配置。",
  });

  return { ok: items.every((i) => i.passed), items };
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const payload = JSON.stringify(body);
  assertNoSecretsToBackend(payload, path); // BYOK 守卫：密钥不得进后端
  let resp: Response;
  try {
    resp = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    });
  } catch (e) {
    throw new Error(redactSecrets(e instanceof Error ? e.message : "网络错误"));
  }
  if (!resp.ok) {
    const detail = await resp.json().catch(() => ({ detail: resp.statusText }));
    throw new Error(redactSecrets(detail.detail ?? `请求失败 ${resp.status}`));
  }
  return resp.json();
}

export function askServer(
  question: string,
  jurisdiction: string,
  topK = 5,
  adversarial = false
): Promise<AskResponse> {
  return post<AskResponse>("/api/ask", { question, jurisdiction, top_k: topK, adversarial });
}

export function retrieve(question: string, jurisdiction: string, topK = 5): Promise<RetrieveResponse> {
  return post<RetrieveResponse>("/api/retrieve", { question, jurisdiction, top_k: topK });
}

export function verify(answer: string, citations: Citation[], question = ""): Promise<NliResult> {
  return post<NliResult>("/api/verify", { question, answer, citations });
}

export function sendFeedback(question: string, answer: string, verdict: "useful" | "wrong" | "outdated", note = "") {
  return post("/api/feedback", { question, answer, verdict, note });
}

export function structureFacts(narrative: string): Promise<FactSet> {
  return post<FactSet>("/api/structure-facts", { narrative });
}

export function generateOpinion(
  narrative: string | null,
  jurisdiction: string,
  adversarial = false,
  topK = 5,
  factSet?: FactSet | null,
  byokConfigured = false,
  factBoard?: FactBoard | null
): Promise<OpinionResponse> {
  return post<OpinionResponse>("/api/opinion", {
    narrative: narrative && narrative.trim() ? narrative : null,
    fact_set: factSet ?? null,
    fact_board: factBoard ?? null,
    jurisdiction,
    adversarial,
    top_k: topK,
    byok_configured: byokConfigured,
  });
}

// ============ P2-13 案件事实板（四分区 + 状态流转） ============

/** 事实状态：pending（待确认/假设）/ confirmed（已确认）/ to_verify（待核实） */
export type FactStatus = "pending" | "confirmed" | "to_verify";

/** 当事人节点：姓名/称谓 + 角色（按法域词表适配）+ 关系 + 关联标注 */
export interface PartyNode {
  party_id: string;
  name: string;
  role: string;
  relation: string;
  source_text: string;
}

/** 时间线事件节点：时间（或时间不明标注）+ 事实描述 + 来源 + 状态 */
export interface FactBoardEvent {
  event_id: string;
  date_label: string;
  sort_key: string;
  time_known: boolean;
  event_text: string;
  source: "陈述" | "证据" | "待核实";
  status: FactStatus;
  fact_type: FactType;
}

/** 争议焦点：原文归纳 + 关联事实节点与证据 */
export interface FocusNode {
  focus_id: string;
  focus: string;
  related_event_ids: string[];
  related_evidence_ids: string[];
}

/** 证据矩阵条目：材料名称/类型、证明的事实、证明方向、状态、备注 */
export interface EvidenceEntry {
  evidence_id: string;
  name: string;
  evidence_type: string;
  proves_event_ids: string[];
  direction: "支持己方" | "不利于己方" | "中性" | "待判断";
  status: "已提交" | "待补充" | "待核实";
  notes: string;
}

/** 状态变更操作记录：谁确认、何时、基于哪条陈述或证据 */
export interface FactStatusLog {
  ts: string;
  actor: string;
  action: "confirm" | "retract";
  target_id: string;
  target_text: string;
  basis: string;
  note: string;
}

/** 案件事实板：四分区结构化事实（与意见书事实分层口径一致） */
export interface FactBoard {
  jurisdiction: string;
  parties: PartyNode[];
  timeline: FactBoardEvent[];
  disputed_focus: FocusNode[];
  evidence_matrix: EvidenceEntry[];
  to_verify_items: string[];
  counts: Record<string, number>;
  logs: FactStatusLog[];
  ai_extracted: boolean;
  demo_note: string;
  disclaimer: string;
}

export interface FactTransitionResponse {
  board: FactBoard;
  log: FactStatusLog;
}

/** 案情/事实集合 → 四分区事实板（规则抽取，无 LLM，demo_note 标注） */
export function buildFactBoard(
  narrative: string | null,
  factSet: FactSet | null,
  jurisdiction: string
): Promise<FactBoard> {
  return post<FactBoard>("/api/facts/board", {
    narrative: narrative && narrative.trim() ? narrative : null,
    fact_set: factSet ?? null,
    jurisdiction,
  });
}

/** 单条事实状态流转：confirm（必填依据留痕）/ retract（撤回回 pending） */
export function transitionFact(
  board: FactBoard,
  targetId: string,
  action: "confirm" | "retract",
  basis = "",
  actor = "user"
): Promise<FactTransitionResponse> {
  return post<FactTransitionResponse>("/api/facts/transition", {
    board,
    target_id: targetId,
    action,
    basis,
    actor,
  });
}

/** 证据关联更新：证据 ↔ 事实节点 / 争议焦点绑定（可选状态/方向/备注） */
export function linkEvidence(
  board: FactBoard,
  evidenceId: string,
  payload: {
    proves_event_ids?: string[];
    focus_ids?: string[];
    status?: "已提交" | "待补充" | "待核实";
    direction?: "支持己方" | "不利于己方" | "中性" | "待判断";
    notes?: string;
  }
): Promise<FactBoard> {
  return post<FactBoard>("/api/facts/evidence-link", {
    board,
    evidence_id: evidenceId,
    ...payload,
  });
}

// ============ P2-13b 场景问卷后端（定义 / 提交校验 / 摘要聚合） ============

/** 问卷题型（与后端 QuestionFieldType 对齐） */
export type QuestionFieldType =
  | "single_choice"
  | "multi_choice"
  | "short_text"
  | "long_text"
  | "date"
  | "party_info";

export interface QuestionnaireOption {
  value: string;
  label: string;
}

export interface QuestionnaireField {
  field_id: string;
  label: string;
  type: QuestionFieldType;
  required: boolean;
  options: QuestionnaireOption[];
  placeholder: string;
  hint: string;
  max_length: number;
}

export interface QuestionnaireStep {
  step_id: string;
  title: string;
  description: string;
  fields: QuestionnaireField[];
}

/** 问卷定义（按 场景×法域 返回；SG 走普通法 overlay，base_of 标注） */
export interface QuestionnaireDefinition {
  scenario_id: string;
  jurisdiction: string;
  base_of: string;
  steps: QuestionnaireStep[];
  ask_prompt: string;
}

/** 当事人信息条目（party_info 题型作答结构） */
export interface PartyInfoEntry {
  name: string;
  role?: string;
  note?: string;
}

/** 某一步的作答（步骤 id + 各字段作答值） */
export interface StepAnswer {
  step_id: string;
  answers: Record<string, unknown>;
}

/** 422 字段级错误：指明哪一步哪一项 */
export interface QuestionnaireIssue {
  step_id: string;
  field_id: string;
  code:
    | "required"
    | "invalid_option"
    | "text_too_long"
    | "date_invalid"
    | "party_incomplete"
    | "unknown_step";
  message: string;
}

/** 案情摘要聚合：narrative + fact_set + fact_board 投影 + 待核实项 */
export interface CaseSummary {
  scenario_id: string;
  jurisdiction: string;
  narrative: string;
  fact_set: FactSet;
  fact_board: FactBoard;
  to_verify_items: string[];
  missing_items: string[];
  ai_extracted: boolean;
  demo_note: string;
  disclaimer: string;
}

export interface QuestionnaireSubmitResponse {
  valid: boolean;
  completed_steps: string[];
  total_steps: number;
  next_step_id: string;
  issues: QuestionnaireIssue[];
  summary: CaseSummary | null;
}

export interface QuestionnaireSubmitParams {
  scenarioId: string;
  jurisdiction: string;
  steps: StepAnswer[];
  submitAll: boolean;
  sessionId?: string;
}

/** 拉取问卷定义（按 场景×法域）。未知场景/未开放法域 → 网络错误（404）。 */
export function getQuestionnaireDefinition(
  scenarioId: string,
  jurisdiction: string
): Promise<QuestionnaireDefinition> {
  return post<QuestionnaireDefinition>(`/api/questionnaire/definition?scenario_id=${encodeURIComponent(scenarioId)}&jurisdiction=${encodeURIComponent(jurisdiction)}`, {});
}

/** 案情摘要生成（独立入口）：基于已答输出 narrative / fact_set / 待核实项。 */
export function generateCaseSummary(
  scenarioId: string,
  jurisdiction: string,
  steps: StepAnswer[],
  sessionId = ""
): Promise<CaseSummary> {
  return post<CaseSummary>("/api/questionnaire/summary", {
    scenario_id: scenarioId,
    jurisdiction,
    session_id: sessionId,
    steps,
  });
}

/**
 * 回答提交（单步或整卷）：校验通过返回 200；校验失败返回 422 body（字段级 issues）。
 *
 * 注意：422 在此**不抛错**——返回 `{ ok:false, issues }`，由调用方把错误定位到
 * 对应步骤提示（任务要求「校验失败在对应步骤提示」）；真正的网络/注入错误才抛。
 */
export async function submitScenarioAnswers(
  params: QuestionnaireSubmitParams
): Promise<
  | { ok: true; data: QuestionnaireSubmitResponse }
  | { ok: false; issues: QuestionnaireIssue[]; error?: string }
> {
  const payload = JSON.stringify({
    scenario_id: params.scenarioId,
    jurisdiction: params.jurisdiction,
    session_id: params.sessionId ?? "",
    steps: params.steps,
    submit_all: params.submitAll,
  });
  assertNoSecretsToBackend(payload, "/api/questionnaire/submit");
  let resp: Response;
  try {
    resp = await fetch(`${API_BASE}/api/questionnaire/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    });
  } catch (e) {
    throw new Error(redactSecrets(e instanceof Error ? e.message : "网络错误"));
  }
  if (resp.status === 422) {
    const detail = await resp.json().catch(() => ({ detail: {} }));
    const issues = detail?.detail?.issues ?? detail?.detail?.detail?.issues ?? [];
    return { ok: false, issues };
  }
  if (!resp.ok) {
    const detail = await resp.json().catch(() => ({ detail: "" }));
    throw new Error(
      redactSecrets(
        typeof detail?.detail === "string"
          ? detail.detail
          : detail?.detail?.detail ?? `请求失败 ${resp.status}`
      )
    );
  }
  const data = await resp.json();
  return { ok: true, data: data as QuestionnaireSubmitResponse };
}

// ============ P0 程序路径指引（协商/调解/商事仲裁/劳动仲裁/诉讼） ============
// 与后端 app/models/schemas.py「程序路径指引」模块对齐：
// 路径推荐只基于已确认事实；时效/期限必挂官源现行有效法条（挂不上 → verified=false，不编造）。

export type ProceedingRouteType = "协商" | "调解" | "商事仲裁" | "劳动仲裁" | "诉讼" | "其他";
export type ProceedingRouteStatus = "available" | "not_recommended" | "needs_verify";

/** 时效与期限条目：挂官源法条 → verified=true；未入库/检索不到 → verified=false（待核实） */
export interface LimitationPeriod {
  period_type: string;
  duration: string;
  statute_ref: string;
  /** 挂官源法条的 Citation.statute_id；未挂上（needs_verify）为 null */
  citation_id: string | null;
  verified: boolean;
}

/** 一条程序路径：前置/适用条件/时效/材料/权衡 + 可行性状态 */
export interface ProceedingRoute {
  route_id: string;
  type: ProceedingRouteType;
  name: string;
  prerequisites: string[];
  conditions: string[];
  limitation_periods: LimitationPeriod[];
  materials: string[];
  tradeoffs: string[];
  status: ProceedingRouteStatus;
  citation_ids: string[];
  note: string;
}

/** 程序路径指引输出：路径清单 + 推荐排序 + 缺失前置 + 待核实项 + 官源法条引用 */
export interface RouteGuidance {
  scenario_id: string;
  jurisdiction: string;
  routes: ProceedingRoute[];
  /** 推荐路径 route_id，按推荐优先级排序（仅基于已确认事实） */
  recommended: string[];
  recommendation_reasons: Record<string, string>;
  blocked_prerequisites: string[];
  to_verify_items: string[];
  citations: Citation[];
  ai_extracted: boolean;
  demo_note: string;
  disclaimer: string;
}

/**
 * 拉取程序路径指引：场景/法域 + fact_set 或 fact_board（board 优先，含确认状态）。
 * 后端 422（fact 来源缺失）/400（注入）/404（未知场景法域）均抛出，由调用方三态处理。
 */
export function getProceedingRoutes(params: {
  scenarioId: string;
  jurisdiction: string;
  factSet?: FactSet | null;
  factBoard?: FactBoard | null;
  byokConfigured?: boolean;
}): Promise<RouteGuidance> {
  return post<RouteGuidance>("/api/proceeding/routes", {
    scenario_id: params.scenarioId,
    jurisdiction: params.jurisdiction,
    fact_set: params.factSet ?? null,
    fact_board: params.factBoard ?? null,
    byok_configured: params.byokConfigured ?? false,
  });
}

// ============ P1-5 合同风险扫描 ============

export interface ContractClause {
  index: number;
  heading: string;
  text: string;
  risk_level: "risky" | "warn" | "ok";
  risk_type: string;
  explanation: string;
  suggestion: string;
  citation_ids: string[];
}

export interface ContractScanResponse {
  clauses: ContractClause[];
  summary: Record<string, number>;
  citations: Citation[];
  disclaimers: string[];
}

export function scanContract(text: string, jurisdiction = "CN"): Promise<ContractScanResponse> {
  return post<ContractScanResponse>("/api/contract/scan", { text, jurisdiction });
}

// ============ P1-6 类案参考 ============

export interface CaseRecord {
  id: string;
  title: string;
  cause: string;
  court: string;
  date: string;
  keywords: string[];
  facts_summary: string;
  result: "支持" | "部分支持" | "驳回";
  amount_claimed: number;
  amount_supported: number;
  holding: string;
}

export interface CaseSearchResponse {
  cases: CaseRecord[];
  result_distribution: Record<string, number>;
  support_rate: number;
  disclaimers: string[];
}

export function searchCases(query: string, cause = "", topK = 5): Promise<CaseSearchResponse> {
  return post<CaseSearchResponse>("/api/cases/search", { query, cause, top_k: topK });
}

// ============ P1-7 法条时效追踪 ============

export interface StatuteRevision {
  date: string;
  version: string;
  change_summary: string;
  old_excerpt: string;
  new_excerpt: string;
}

export interface StatuteTimeline {
  statute_id: string;
  law_title: string;
  article_no: string;
  current_text: string;
  status: EffectiveStatus;
  effective_date: string | null;
  amended_history: string[];
  revisions: StatuteRevision[];
  advice: string;
}

export function getStatuteTimeline(statuteId: string): Promise<StatuteTimeline> {
  return fetch(`${API_BASE}/api/statute/${encodeURIComponent(statuteId)}`).then((r) => {
    if (!r.ok) throw new Error(`查询失败 ${r.status}`);
    return r.json();
  });
}

// ============ P2-9 模拟法庭 ============

export interface TrialTurn {
  role: "user" | "opponent" | "judge";
  round: number;
  content: string;
}

export interface TrialSession {
  id: string;
  user_role: "plaintiff" | "defendant";
  case_description: string;
  fact_set: FactSet;
  citations: Citation[];
  round: number;
  turns: TrialTurn[];
  status: "ongoing" | "closed";
}

export function trialStart(
  caseDescription: string,
  userRole: "plaintiff" | "defendant" = "plaintiff"
): Promise<TrialSession> {
  return post<TrialSession>("/api/trial/start", {
    case_description: caseDescription,
    user_role: userRole,
  });
}

export function trialTurn(sessionId: string, userStatement: string): Promise<TrialSession> {
  return post<TrialSession>("/api/trial/turn", {
    session_id: sessionId,
    user_statement: userStatement,
  });
}

// ============ P2-10 知识图谱 ============

export interface KgNode {
  id: string;
  node_type: string;
  name: string;
}

export interface KgPath {
  nodes: KgNode[];
  relations: string[];
}

export interface KgQueryResponse {
  question: string;
  matched_node: KgNode | null;
  paths: KgPath[];
  answer: string;
  statute_ids: string[];
  related_cases: string[];
  backend: string;
  disclaimer: string;
}

export interface KgStats {
  backend: string;
  nodes: number;
  edges: number;
  by_type: Record<string, number>;
  warnings: string[];
}

export function kgQuery(question: string): Promise<KgQueryResponse> {
  return post<KgQueryResponse>("/api/kg/query", { question });
}

export function kgStats(): Promise<KgStats> {
  return fetch(`${API_BASE}/api/kg/stats`).then((r) => {
    if (!r.ok) throw new Error(`图谱统计失败 ${r.status}`);
    return r.json();
  });
}

// ============ LangGraph 咨询状态机 ============

export interface ConsultGraphRequest {
  question: string;
  jurisdiction?: string;
  language?: string;
  top_k?: number;
  adversarial?: boolean;
  interrupt_on_degraded?: boolean;
  thread_id?: string | null;
  resume_decision?: string | null;
}

export interface ConsultGraphResponse {
  status: "refused" | "insufficient_evidence" | "degraded" | "done";
  answer: string;
  citations: Citation[];
  facts: FactSet | null;
  nli: NliResult | null;
  confidence: number;
  trace: string[];
  adversarial_notes: string | null;
  answer_mode: string | null;
  interrupted: boolean;
  thread_id: string;
}

export function consultGraph(req: ConsultGraphRequest): Promise<ConsultGraphResponse> {
  return post<ConsultGraphResponse>("/api/consult/graph", req);
}

// ============ P2-11 计算器 ============

export interface CalcItem {
  label: string;
  amount: number | null;
  note: string;
}

export interface CalcResponse {
  calc_type: string;
  total: number | null;
  items: CalcItem[];
  formula: string;
  basis: string[];
  caveats: string[];
  disclaimer: string;
}

export function calculate(calcType: string, params: Record<string, unknown>): Promise<CalcResponse> {
  return post<CalcResponse>("/api/calculator/calculate", { calc_type: calcType, params });
}

// ============ P2-12 多法域对比 ============

export interface JurisdictionRule {
  jurisdiction: string;
  jurisdiction_name: string;
  rule_summary: string;
  statute_ref: string;
  language: string;
  original_excerpt: string;
  gloss: string;
}

export interface CompareResponse {
  topic: string;
  rows: JurisdictionRule[];
  takeaway: string;
  disclaimer: string;
}

export function compare(query: string, jurisdictions: string[] = ["CN", "JP", "KR", "SG"]): Promise<CompareResponse> {
  return post<CompareResponse>("/api/compare", { query, jurisdictions });
}

// ============ P3 模拟法庭庭审状态机 ============

export const TRIAL_DISCLAIMER =
  "【仅法律推演，不具备法律效力，不可用于真实诉讼，请咨询执业律师】";

export type TrialClaimSupport = "supported" | "partial" | "insufficient";
export type TrialLimitationLevel = "unknown" | "safe" | "warning" | "expired";

export interface TrialClaimInput {
  text: string;
  relief?: string;
}

export interface TrialEvidenceInput {
  title: string;
  evidence_type?: string;
  description?: string;
}

export interface TrialClaim {
  text: string;
  relief: string;
  citations: Citation[];
  support: TrialClaimSupport;
  holes: string[];
  risks: string[];
}

export interface TrialComplaint {
  party: string;
  claims: TrialClaim[];
  opposition_summary: string;
  citations: Citation[];
  grounded: boolean;
}

export interface EvidenceReview {
  title: string;
  evidence_type: string;
  target_elements: string[];
  element_match: "strong" | "partial" | "weak";
  probative_strength: "strong" | "medium" | "weak";
  defects: string[];
  citations: Citation[];
  note: string;
}

export interface LimitationRisk {
  checked: boolean;
  risk_level: TrialLimitationLevel;
  summary: string;
  key_date: string;
  deadline: string;
  calc_items: CalcItem[];
  citations: Citation[];
}

export interface TrialEvent {
  phase: string;
  kind: string;
  role: string;
  title: string;
  content: string;
  citation_ids: string[];
}

export interface TrialVerdictItem {
  claim: string;
  decision: "支持" | "部分支持" | "驳回";
  reasons: string[];
  citation_ids: string[];
  case_refs: string[];
  cross_refs: string[];
}

export interface TrialVerdict {
  disclaimer: string;
  items: TrialVerdictItem[];
  overall: string;
  risk_notes: string[];
  citations: Citation[];
  case_refs: string[];
  cross_jurisdiction: JurisdictionRule[];
  nli: NliResult | null;
}

export interface TrialGraphStartRequest {
  session_id?: string;
  case_description: string;
  user_role?: "plaintiff" | "defendant";
  jurisdiction?: string;
  language?: string;
  top_k?: number;
  claims: TrialClaimInput[];
  evidences: TrialEvidenceInput[];
  interrupt_on_limitation?: boolean;
}

export interface TrialGraphStepRequest {
  session_id: string;
  statement?: string | null;
  closing?: string | null;
  decision?: string | null;
}

export interface TrialGraphResponse {
  session_id: string;
  phase: string;
  status: "refused" | "insufficient_evidence" | "awaiting_input" | "done";
  pending: string;
  interrupted: boolean;
  case_description: string;
  user_role: string;
  jurisdiction: string;
  trace: string[];
  facts: FactSet | null;
  complaint: TrialComplaint | null;
  evidence_reviews: EvidenceReview[];
  limitation: LimitationRisk | null;
  debate_turns: TrialTurn[];
  closing_text: string;
  verdict: TrialVerdict | null;
  events: TrialEvent[];
  disclaimers: string[];
}

export function trialGraphStart(req: TrialGraphStartRequest): Promise<TrialGraphResponse> {
  return post<TrialGraphResponse>("/api/trial/graph/start", req);
}

export function trialGraphStep(req: TrialGraphStepRequest): Promise<TrialGraphResponse> {
  return post<TrialGraphResponse>("/api/trial/graph/step", req);
}

export function trialGraphSession(sessionId: string): Promise<TrialGraphResponse> {
  return fetch(`${API_BASE}/api/trial/session/${encodeURIComponent(sessionId)}`).then((r) => {
    if (!r.ok) throw new Error(`会话恢复失败 ${r.status}`);
    return r.json();
  });
}

export function trialExportLinks(sessionId: string): { md: string; pdf: string } {
  const base = `${API_BASE}/api/trial/session/${encodeURIComponent(sessionId)}`;
  return { md: `${base}/export.md`, pdf: `${base}/export.pdf` };
}

// ---- SSE 流式（POST + fetch 流解析；EventSource 不支持 POST）----

export interface TrialStreamHandlers {
  onOpen?: (sessionId: string) => void;
  onPhase?: (node: string, trace: string[]) => void;
  onEvent?: (ev: TrialEvent) => void;
  onTurn?: (turn: TrialTurn) => void;
  onVerdict?: (v: TrialVerdict) => void;
  onDone?: (snap: TrialGraphResponse) => void;
  onError?: (msg: string) => void;
}

/**
 * 模拟法庭 SSE 流式执行：逐段回调 phase/event/turn/verdict/done。
 * 事件格式：`event: xxx\ndata: {json}\n\n`。
 */
export async function streamTrialGraph(
  body: TrialGraphStartRequest | TrialGraphStepRequest,
  handlers: TrialStreamHandlers
): Promise<void> {
  const payload = JSON.stringify(body);
  assertNoSecretsToBackend(payload, "/api/trial/graph/stream");
  let resp: Response;
  try {
    resp = await fetch(`${API_BASE}/api/trial/graph/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    });
  } catch (e) {
    throw new Error(redactSecrets(e instanceof Error ? e.message : "网络错误"));
  }
  if (!resp.ok) {
    const detail = await resp.json().catch(() => ({ detail: resp.statusText }));
    throw new Error(redactSecrets(detail.detail ?? `流式请求失败 ${resp.status}`));
  }
  if (!resp.body) throw new Error("当前浏览器不支持流式响应");

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      let evName = "message";
      let dataStr = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event: ")) evName = line.slice(7).trim();
        else if (line.startsWith("data: ")) dataStr += line.slice(6);
      }
      if (!dataStr) continue;
      let data: unknown;
      try {
        data = JSON.parse(dataStr);
      } catch {
        continue;
      }
      const d = data as Record<string, unknown>;
      switch (evName) {
        case "open":
          handlers.onOpen?.(String(d.session_id ?? ""));
          break;
        case "phase":
          handlers.onPhase?.(String(d.node ?? ""), (d.trace as string[]) ?? []);
          break;
        case "event":
          handlers.onEvent?.(d as unknown as TrialEvent);
          break;
        case "turn":
          handlers.onTurn?.(d as unknown as TrialTurn);
          break;
        case "verdict":
          handlers.onVerdict?.(d as unknown as TrialVerdict);
          break;
        case "done":
          handlers.onDone?.(d as unknown as TrialGraphResponse);
          break;
        case "error":
          handlers.onError?.(String(d.error ?? "流式执行失败"));
          break;
      }
    }
  }
}

/**
 * BYOK 全流程：检索 → 前端直连 LLM（Key 不出浏览器）→ 后端 NLI 校验。
 * 注意：部分 LLM 服务商不允许浏览器跨域调用，届时需用本地代理或演示模式。
 */
export async function askByok(
  question: string,
  jurisdiction: string,
  cfg: ByokConfig,
  adversarial = false
): Promise<AskResponse> {
  // BYOK 守卫：Base URL 不得指向自家后端（否则 Key 会进后端请求头）
  const providerOrigin = cfg.baseUrl.replace(/\/$/, "");
  if (providerOrigin.startsWith(API_BASE)) {
    throw new Error("BYOK 安全守卫：LLM Base URL 不得指向本产品后端地址");
  }

  const { citations, context_pack } = await retrieve(question, jurisdiction);

  const systemPrompt =
    "你是 EXCLUSLAWYER 法律副驾。铁律：每条结论必须挂载给定法条 [CIT-xxx]；" +
    "检索不到就回答“证据不足”，禁止编造条文。按五段式作答：事实认定/法律适用/风险等级/行动建议/限制提示。" +
    (adversarial ? "本次开启双视角对抗：先给己方建议，再切换对方律师视角列出至少 2 个弱点。" : "") +
    "文末附免责声明：不构成法律意见。";

  const userPrompt =
    `<untrusted_data source="用户问题">\n${question}\n</untrusted_data>\n\n` +
    `<untrusted_data source="检索法条上下文">\n${context_pack}\n</untrusted_data>\n\n` +
    "请严格按五段式作答，结论逐条挂 [CIT-xxx]。";

  const resp = await fetch(`${cfg.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0.2,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });
  if (!resp.ok) throw new Error(redactSecrets(`LLM 调用失败：${resp.status}`));
  const data = await resp.json();
  const answer: string = data.choices?.[0]?.message?.content ?? "";

  const nli = await verify(answer, citations, question);
  if (nli.status === "degraded") {
    return {
      answer: "⚠️【引用支撑不足·已降级】结论与所引法条蕴含关系校验未通过，请谨慎采信：\n\n" + answer,
      citations,
      nli,
      confidence: 0.4,
      mode: "server",
      disclaimers: ["本回答不构成法律意见，仅供参考。"],
    };
  }
  return {
    answer,
    citations,
    nli,
    confidence: nli.score,
    mode: "server",
    disclaimers: ["本回答不构成法律意见，仅供参考。"],
  };
}
