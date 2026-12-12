"use client";

import { useState } from "react";
import {
  FileSearch,
  FileText,
  Gavel,
  GitBranch,
  Loader2,
  Scale,
  ThumbsDown,
  ThumbsUp,
  History,
  Wrench,
} from "lucide-react";
import ByokSettings from "@/components/ByokSettings";
import CaseView from "@/components/CaseView";
import CitationPanel from "@/components/CitationPanel";
import ContractView from "@/components/ContractView";
import FactBoardPanel from "@/components/FactBoardPanel";
import LegalDisclaimer from "@/components/LegalDisclaimer";
import OpinionPanel from "@/components/OpinionPanel";
import ProceedingRoutesPanel from "@/components/ProceedingRoutesPanel";
import { PlainAnswerSection } from "@/components/PlainAnswerCard";
import PlainToggle from "@/components/PlainToggle";
import ProductBar from "@/components/ProductBar";
import ScenarioEntry from "@/components/ScenarioEntry";
import { SkeletonCard } from "@/components/Skeleton";
import ToolboxView from "@/components/ToolboxView";
import MockTrialView from "@/components/MockTrialView";
import { showToast } from "@/components/Toast";
import {
  AskResponse,
  ByokConfig,
  CaseSearchResponse,
  ConsultGraphResponse,
  ContractScanResponse,
  FactBoard,
  FactSet,
  OpinionResponse,
  RouteGuidance,
  askByok,
  askServer,
  buildFactBoard,
  consultGraph,
  generateOpinion,
  getProceedingRoutes,
  scanContract,
  searchCases,
  sendFeedback,
  transitionFact,
} from "@/lib/api";
import type { JurisdictionCode, Scenario, ScenarioId } from "@/config/scenarios";

const JURISDICTIONS = [
  { code: "CN", label: "中国" },
  { code: "JP", label: "日本" },
  { code: "KR", label: "韩国" },
  { code: "SG", label: "新加坡" },
];

const MODES = [
  { id: "consult", label: "法律咨询", icon: Scale },
  { id: "contract", label: "合同风险扫描", icon: FileText },
  { id: "cases", label: "类案参考", icon: FileSearch },
  { id: "trial", label: "模拟法庭", icon: Gavel },
  { id: "tools", label: "工具箱", icon: Wrench },
] as const;

type Mode = (typeof MODES)[number]["id"];

export default function Home() {
  // ---- 通用 ----
  const [mode, setMode] = useState<Mode>("consult");
  const [jurisdiction, setJurisdiction] = useState<JurisdictionCode>("CN");
  const [adversarial, setAdversarial] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [byok, setByok] = useState<ByokConfig>({ baseUrl: "", apiKey: "", model: "" });

  // ---- 咨询模式 ----
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<AskResponse | null>(null);
  const [opinion, setOpinion] = useState<OpinionResponse | null>(null);
  const [opinionLoading, setOpinionLoading] = useState(false);
  const [opinionError, setOpinionError] = useState("");
  // ---- 案件事实板（P2-13）：意见书生成后自动构建，确认/撤回流转 ----
  const [factBoard, setFactBoard] = useState<FactBoard | null>(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [boardError, setBoardError] = useState("");
  // 场景问卷服务端聚合摘要的事实板/事实集（末步整卷提交产出，意见书优先用）
  const [summaryBoard, setSummaryBoard] = useState<FactBoard | null>(null);
  const [summaryFactSet, setSummaryFactSet] = useState<FactSet | null>(null);
  // 程序路径指引（P0）：场景 + 事实板/事实集 → 路径清单（推荐置顶 + 前置/时效/待核实）
  const [activeScenario, setActiveScenario] = useState<ScenarioId>("other");
  const [proceeding, setProceeding] = useState<RouteGuidance | null>(null);
  const [proceedingLoading, setProceedingLoading] = useState(false);
  const [proceedingError, setProceedingError] = useState("");
  const [graph, setGraph] = useState<ConsultGraphResponse | null>(null);

  // ---- 合同模式 ----
  const [contractText, setContractText] = useState("");
  const [contractResult, setContractResult] = useState<ContractScanResponse | null>(null);

  // ---- 类案模式 ----
  const [caseQuery, setCaseQuery] = useState("");
  const [caseResult, setCaseResult] = useState<CaseSearchResponse | null>(null);

  const canUseByok = Boolean(byok.apiKey && byok.baseUrl && byok.model);

  function resetResults() {
    setError("");
    setResult(null);
    setOpinion(null);
    setOpinionError("");
    setGraph(null);
    setFactBoard(null);
    setBoardError("");
    setSummaryBoard(null);
    setSummaryFactSet(null);
    setProceeding(null);
    setProceedingError("");
  }

  /** 程序路径指引：场景 + 事实板/事实集（board 优先，含确认状态）→ 路径清单。 */
  async function fetchProceeding(opts?: {
    scenarioId?: ScenarioId;
    factBoard?: FactBoard | null;
    factSet?: FactSet | null;
  }) {
    const sid = opts?.scenarioId ?? activeScenario;
    const fb = opts?.factBoard !== undefined ? opts.factBoard : factBoard ?? summaryBoard;
    const fs = opts?.factSet !== undefined ? opts.factSet : summaryFactSet;
    // 422 要求 fact_set/fact_board 至少一个；都没有则清空不请求（避免 422 报错态）
    if (!fb && !fs) {
      setProceeding(null);
      return;
    }
    setProceedingLoading(true);
    setProceedingError("");
    try {
      setProceeding(
        await getProceedingRoutes({
          scenarioId: sid,
          jurisdiction,
          factBoard: fb ?? null,
          factSet: fs ?? null,
          byokConfigured: Boolean(byok.apiKey),
        })
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : "程序路径指引生成失败";
      setProceedingError(msg);
      showToast(msg, "error");
    } finally {
      setProceedingLoading(false);
    }
  }

  /** 案件事实板：意见书 fact_set → 四分区事实板（规则抽取接口，无 LLM）。 */
  async function fetchBoard(fs: FactSet) {
    setBoardLoading(true);
    setBoardError("");
    try {
      setFactBoard(await buildFactBoard(null, fs, jurisdiction));
    } catch (e) {
      const msg = e instanceof Error ? e.message : "事实板构建失败";
      setBoardError(msg);
      showToast(msg, "error");
    } finally {
      setBoardLoading(false);
    }
  }

  /** 事实状态流转（确认/撤回）：后端校验 + 留痕，前端持有最新板。 */
  async function onFactTransition(
    targetId: string,
    action: "confirm" | "retract",
    basis: string
  ) {
    if (!factBoard) return;
    try {
      const resp = await transitionFact(factBoard, targetId, action, basis);
      setFactBoard(resp.board);
      showToast(action === "confirm" ? "事实已确认并留痕" : "已撤回确认（留痕）", "ok");
      // 事实状态变化 → 重新生成程序路径指引（推荐只基于已确认事实，需随确认态联动）
      void fetchProceeding({ factBoard: resp.board, factSet: summaryFactSet });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "状态流转失败";
      showToast(msg, "error");
      throw e;
    }
  }

  async function onAsk() {
    if (!question.trim() || loading) return;
    setLoading(true);
    resetResults();
    try {
      const resp = canUseByok
        ? await askByok(question, jurisdiction, byok, adversarial)
        : await askServer(question, jurisdiction, 5, adversarial);
      setResult(resp);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "请求失败，请检查后端是否已启动";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }

  /** LangGraph 状态机深度咨询（/api/consult/graph）：全程 trace + 人工裁决中断恢复。 */
  async function onGraphConsult(resume?: "approve" | "reject") {
    if (loading) return;
    if (!resume && !question.trim()) return;
    setLoading(true);
    if (!resume) resetResults();
    try {
      const resp = await consultGraph({
        question,
        jurisdiction,
        adversarial,
        interrupt_on_degraded: true,
        thread_id: resume ? graph?.thread_id : null,
        resume_decision: resume ?? null,
      });
      setGraph(resp);
      if (resp.interrupted) {
        showToast("NLI 校验降级，已挂起等待人工裁决", "warn");
      } else if (resp.status === "refused") {
        showToast("请求被安全策略拒绝", "error");
      } else {
        showToast(`状态机执行完成：${resp.status}`, "ok");
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "状态机执行失败";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }

  async function onOpinion() {
    if (!question.trim() || opinionLoading) return;
    setOpinionLoading(true);
    setOpinionError("");
    resetResults();
    try {
      const resp = await generateOpinion(
        question,
        jurisdiction,
        adversarial,
        5,
        // 意见书 fact_set 兜底：问卷聚合摘要（当事人陈述，未确认）
        summaryFactSet,
        Boolean(byok.apiKey),
        // fact_board 优先级：用户确认过的事实板 > 问卷原始聚合板
        factBoard ?? summaryBoard
      );
      setOpinion(resp);
      // 自动构建案件事实板（意见书 fact_set → 四分区板）
      if (resp.fact_set) void fetchBoard(resp.fact_set);
      // 生成程序路径指引（事实板优先，含确认状态；推荐只基于已确认事实）
      void fetchProceeding({
        scenarioId: activeScenario,
        factBoard: factBoard ?? summaryBoard,
        factSet: resp.fact_set ?? summaryFactSet,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "请求失败，请检查后端是否已启动";
      setOpinionError(msg);
      showToast(msg, "error");
    } finally {
      setOpinionLoading(false);
    }
  }

  async function onScanContract() {
    if (!contractText.trim() || loading) return;
    setLoading(true);
    setError("");
    setContractResult(null);
    try {
      setContractResult(await scanContract(contractText, jurisdiction));
    } catch (e) {
      const msg = e instanceof Error ? e.message : "请求失败，请检查后端是否已启动";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }

  async function onSearchCases() {
    if (!caseQuery.trim() || loading) return;
    setLoading(true);
    setError("");
    setCaseResult(null);
    try {
      setCaseResult(await searchCases(caseQuery));
    } catch (e) {
      const msg = e instanceof Error ? e.message : "请求失败，请检查后端是否已启动";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }

  async function onFeedback(verdict: "useful" | "wrong" | "outdated") {
    if (!result) return;
    await sendFeedback(question, result.answer, verdict).catch(() => {});
    showToast(
      verdict === "useful" ? "感谢反馈！" : "已记录，样本将进入 Golden Set 迭代。",
      "ok"
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* 顶部：产品标识 + 法域选择器 */}
      <ProductBar
        jurisdiction={jurisdiction}
        onJurisdictionChange={(j) => setJurisdiction(j)}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        {/* 左：模式化主工作区 */}
        <div className="flex flex-col gap-5">
          {/* 模式切换 */}
          <nav className="flex flex-wrap gap-2" aria-label="功能模式切换">
            {MODES.map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  aria-pressed={mode === m.id}
                  aria-label={`切换到${m.label}`}
                  className={`btn ${mode === m.id ? "btn-primary" : "btn-ghost"}`}
                  onClick={() => setMode(m.id)}
                >
                  <Icon size={16} aria-hidden /> {m.label}
                </button>
              );
            })}
          </nav>

          {/* ===== 法律咨询模式 ===== */}
          {mode === "consult" && (
            <>
              {/* 场景化入口：选场景 → 问卷 → 结构化摘要预填提问框（+ 服务端聚合摘要入事实板/意见书链路） */}
              <ScenarioEntry
                jurisdiction={jurisdiction}
                onJurisdictionChange={(j) => setJurisdiction(j)}
                onSummary={(summary, scenario, caseSummary) => {
                  setQuestion(summary);
                  // 记住所选场景（供程序路径指引接口 scenario_id 使用）
                  setActiveScenario(scenario.id);
                  // 服务端聚合摘要的 fact_set / fact_board 进入意见书与事实板链路（未确认事实保持 pending）
                  if (caseSummary) {
                    setSummaryFactSet(caseSummary.fact_set);
                    setSummaryBoard(caseSummary.fact_board);
                  } else {
                    setSummaryFactSet(null);
                    setSummaryBoard(null);
                  }
                }}
              />

              <section className="card p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-semibold text-fg">法律咨询（检索 → 引用回答 / 五段式意见书）</h1>
                  <PlainToggle className="ml-auto" />
                </div>
                <p className="mt-1 text-xs text-fg-subtle">
                  铁律：每条结论必挂现行有效法条原文；检索不到就说「证据不足」，不编造。
                </p>
                <textarea
                  className="textarea mt-4 h-32 resize-y"
                  placeholder="例如：公司拖欠我三个月工资，我打算离职并索赔，法律上怎么处理？"
                  aria-label="法律问题描述"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onAsk();
                  }}
                />
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <select
                    className="select w-auto"
                    value={jurisdiction}
                    aria-label="选择法域"
                    onChange={(e) => setJurisdiction(e.target.value as JurisdictionCode)}
                  >
                    {JURISDICTIONS.map((j) => (
                      <option key={j.code} value={j.code}>
                        法域：{j.label}
                      </option>
                    ))}
                  </select>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-fg-muted">
                  <input
                    type="checkbox"
                    checked={adversarial}
                    onChange={(e) => setAdversarial(e.target.checked)}
                    className="accent-accent"
                    aria-label="开启双视角对抗模式"
                  />
                  双视角对抗（附对方律师视角找漏洞）
                </label>
                <button
                  className="btn btn-ghost ml-auto"
                  onClick={() => onGraphConsult()}
                  disabled={loading || !question.trim()}
                  title="LangGraph 状态机全流程（含 NLI 降级人工裁决）"
                  aria-label="状态机深度咨询"
                >
                  {loading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <GitBranch size={16} aria-hidden />}
                  状态机深度咨询
                </button>
                <button
                  className="btn btn-ghost"
                  onClick={onOpinion}
                  disabled={opinionLoading || !question.trim()}
                  title="事实结构化 + 检索 + 五段式意见书"
                  aria-label="生成法律意见书"
                >
                  {opinionLoading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <FileText size={16} aria-hidden />}
                  生成法律意见书
                </button>
                <button
                  className="btn btn-primary"
                  onClick={onAsk}
                  disabled={loading || !question.trim()}
                  aria-label="快速咨询"
                >
                  {loading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
                  {loading ? "分析中…" : "快速咨询"}
                </button>
              </div>
            </section>

            {loading && !opinionLoading && <SkeletonCard lines={4} />}

            {/* 法律意见书：加载中 / 空态 / 报错 / 五段分栏结果 */}
            {mode === "consult" && (
              <OpinionPanel
                opinion={opinion}
                loading={opinionLoading}
                error={opinionError}
                hasInput={Boolean(question.trim())}
                onGenerate={onOpinion}
              />
            )}

            {/* 案件事实板：加载中 / 空态 / 报错重试 / 四分区结果（确认/撤回流转） */}
            {mode === "consult" && (
              <FactBoardPanel
                board={factBoard}
                loading={opinionLoading || boardLoading}
                error={boardError}
                hasInput={Boolean(question.trim())}
                onGenerate={onOpinion}
                onRetry={() => {
                  if (opinion?.fact_set) void fetchBoard(opinion.fact_set);
                }}
                onTransition={onFactTransition}
              />
            )}

            {/* 程序路径指引：推荐路径排序 + 前置程序/时效提示/材料/权衡 + 不可行与待核实区分 + 官源法条溯源 */}
            {mode === "consult" && (
              <ProceedingRoutesPanel
                guidance={proceeding}
                loading={proceedingLoading}
                error={proceedingError}
                hasInput={Boolean(question.trim())}
                onRetry={() =>
                  void fetchProceeding({
                    scenarioId: activeScenario,
                    factBoard: factBoard ?? summaryBoard,
                    factSet: opinion?.fact_set ?? summaryFactSet,
                  })
                }
              />
            )}

            {/* 状态机结果：trace + 中断裁决 */}
            {graph && (
              <section className="card p-5" aria-label="状态机执行结果">
                <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="chip bg-accent/15 text-accent-soft">状态机 · {graph.status}</span>
                  <span className="chip border border-line text-fg-muted">置信度 {(graph.confidence * 100).toFixed(0)}%</span>
                  {graph.nli && (
                    <span className={`chip ${graph.nli.status === "degraded" ? "bg-danger/15 text-dt-ink" : "bg-ok/15 text-dt-ink"}`}>
                      NLI：{graph.nli.status}
                    </span>
                  )}
                </div>

                {/* 通俗模式：白话结论在上，原文/轨迹收进可展开区；关闭时恢复专业展示 */}
                <PlainAnswerSection
                  input={{
                    kind: "graph",
                    text: graph.answer,
                    citations: graph.citations,
                    nli: graph.nli,
                    confidence: graph.confidence,
                    riskNotes: graph.status === "degraded" ? ["本次为降级出稿（经人工批准），结论带降级警示"] : [],
                  }}
                  sourceLabel="法条原文与专业分析（含执行轨迹）"
                  professional={
                    <article className="whitespace-pre-wrap text-sm leading-7 text-fg-muted">{graph.answer}</article>
                  }
                  source={
                    <>
                      <article className="whitespace-pre-wrap text-sm leading-7 text-fg-muted">{graph.answer}</article>
                      <div className="mt-3" aria-label="状态机执行轨迹（明细）">
                        <p className="text-xs font-medium text-fg-muted">执行轨迹</p>
                        <ol className="mt-1.5 flex flex-wrap gap-1">
                          {graph.trace.map((t, i) => (
                            <li key={i} className="chip border border-line font-mono text-[11px] text-fg-subtle">
                              {t}
                            </li>
                          ))}
                        </ol>
                      </div>
                    </>
                  }
                />

                {graph.adversarial_notes && (
                  <div className="mt-3 rounded-lg border border-danger/30 bg-danger/5 p-3">
                    <p className="text-xs font-semibold text-dt-ink">对方律师视角</p>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-fg-muted">{graph.adversarial_notes}</p>
                  </div>
                )}

                {/* 人工裁决（interrupt 恢复） */}
                {graph.interrupted && (
                  <div className="mt-4 rounded-lg border border-warn/50 bg-warn/10 p-3" role="alertdialog" aria-label="NLI 降级人工裁决">
                    <p className="text-sm font-medium text-dt-ink">
                      NLI 校验降级，已挂起等待人工裁决（thread：{graph.thread_id}）
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button className="btn btn-primary px-3 py-1.5 text-xs" aria-label="批准带降级警示出稿" onClick={() => onGraphConsult("approve")}>
                        批准出稿（带降级警示）
                      </button>
                      <button className="btn btn-danger px-3 py-1.5 text-xs" aria-label="驳回不出结论" onClick={() => onGraphConsult("reject")}>
                        驳回（不出结论）
                      </button>
                    </div>
                  </div>
                )}

                <LegalDisclaimer className="mt-4" />
              </section>
            )}

            {result && (
              <section className="card p-5">
                <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="chip bg-accent/15 text-accent-soft">
                    模式：{result.mode === "server" ? "服务端生成" : "演示模式（摘录法条）"}
                  </span>
                  <span
                    className={`chip ${
                      result.nli.status === "degraded"
                        ? "bg-danger/15 text-dt-ink"
                        : result.nli.status === "pass"
                          ? "bg-ok/15 text-dt-ink"
                          : "bg-warn/15 text-dt-ink"
                    }`}
                  >
                    NLI：
                    {result.nli.status === "pass"
                      ? "结论-依据一致"
                      : result.nli.status === "degraded"
                        ? "支撑不足·已降级"
                        : "未加载模型·未验证"}
                  </span>
                  <span className="chip border border-line text-fg-muted">
                    置信度 {(result.confidence * 100).toFixed(0)}%
                  </span>
                  <PlainToggle className="ml-auto" />
                </div>
                {/* 通俗模式：白话结论在上，原文收进可展开区；关闭时恢复专业展示 */}
                <PlainAnswerSection
                  input={{
                    kind: "ask",
                    text: result.answer,
                    citations: result.citations,
                    nli: result.nli,
                    confidence: result.confidence,
                  }}
                  sourceLabel="法条原文与专业分析"
                  professional={
                    <article className="whitespace-pre-wrap text-sm leading-7 text-fg-muted">{result.answer}</article>
                  }
                  source={
                    <>
                      <article className="whitespace-pre-wrap text-sm leading-7 text-fg-muted">{result.answer}</article>
                      {result.citations.length > 0 && (
                        <div className="mt-3">
                          <p className="text-xs font-medium text-fg-muted">引用法条一览（原文以溯源面板为准）</p>
                          <ul className="mt-1.5 space-y-1">
                            {result.citations.map((c) => (
                              <li key={c.statute_id} className="text-xs leading-5 text-fg-subtle">
                                · 《{c.law_title}》{c.article_no}
                                {c.effective_status !== "effective" ? `（${c.effective_status}）` : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </>
                  }
                />
                <div className="mt-5 flex items-center gap-2 border-t border-line pt-4">
                  <span className="text-xs text-fg-subtle">这条回答对你有帮助吗？</span>
                  <button
                    className="btn btn-ghost px-3 py-1.5 text-xs hover:text-dt-danger"
                    onClick={() => onFeedback("useful")}
                    aria-label="标记回答有用"
                  >
                    <ThumbsUp size={13} aria-hidden /> 有用
                  </button>
                  <button
                    className="btn btn-ghost px-3 py-1.5 text-xs hover:text-dt-danger"
                    onClick={() => onFeedback("wrong")}
                    aria-label="标记回答有误"
                  >
                    <ThumbsDown size={13} aria-hidden /> 有误
                  </button>
                  <button
                    className="btn btn-ghost px-3 py-1.5 text-xs hover:text-dt-danger"
                    onClick={() => onFeedback("outdated")}
                    aria-label="标记引用过时"
                  >
                    <History size={13} aria-hidden /> 引用过时
                  </button>
                </div>
                <LegalDisclaimer className="mt-4" />
              </section>
            )}
          </>
        )}

        {/* ===== 合同风险扫描模式 ===== */}
        {mode === "contract" && (
          <>
            <section className="card p-5">
              <h1 className="text-lg font-semibold text-fg">合同风险扫描（逐条红黄绿标注）</h1>
              <p className="mt-1 text-xs text-fg-subtle">
                粘贴合同全文（支持"第X条"自动切分）。PDF 请用后端 API 提交（pip install pypdf）。
              </p>
              <textarea
                className="textarea mt-4 h-48 resize-y"
                placeholder="把合同全文粘贴到这里……"
                aria-label="合同全文"
                value={contractText}
                onChange={(e) => setContractText(e.target.value)}
              />
              <div className="mt-3 flex items-center gap-3">
                <button
                  className="btn btn-primary ml-auto"
                  onClick={onScanContract}
                  disabled={loading || !contractText.trim()}
                  aria-label="开始扫描合同"
                >
                  {loading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <FileSearch size={16} aria-hidden />}
                  {loading ? "扫描中…" : "开始扫描"}
                </button>
              </div>
            </section>
            {loading && <SkeletonCard lines={5} />}
            {contractResult && <ContractView result={contractResult} />}
          </>
        )}

        {/* ===== 类案参考模式 ===== */}
        {mode === "cases" && (
          <>
            <section className="card p-5">
              <h1 className="text-lg font-semibold text-fg">类案参考（要素匹配 + 裁判结果分布）</h1>
              <p className="mt-1 text-xs text-fg-subtle">
                用要素关键词描述争议（案由/焦点/金额），匹配脱敏类案并统计裁判结果分布。
              </p>
              <textarea
                className="textarea mt-4 h-24 resize-y"
                placeholder="例如：公司未签劳动合同，申请仲裁要求二倍工资"
                aria-label="类案检索关键词"
                value={caseQuery}
                onChange={(e) => setCaseQuery(e.target.value)}
              />
              <div className="mt-3 flex items-center">
                <button
                  className="btn btn-primary ml-auto"
                  onClick={onSearchCases}
                  disabled={loading || !caseQuery.trim()}
                  aria-label="检索类案"
                >
                  {loading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <FileSearch size={16} aria-hidden />}
                  {loading ? "检索中…" : "检索类案"}
                </button>
              </div>
            </section>
            {loading && <SkeletonCard lines={4} />}
            {caseResult && <CaseView result={caseResult} />}
          </>
        )}

        {/* ===== 模拟法庭模式 ===== */}
        {mode === "trial" && <MockTrialView />}

        {/* ===== 工具箱模式 ===== */}
        {mode === "tools" && <ToolboxView />}

        {error && (
          <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-dt-ink" role="alert">
            {error}
          </p>
        )}
      </div>

      {/* 右：BYOK 设置 + 溯源面板 */}
      <div className="flex flex-col gap-5">
        <ByokSettings onChange={setByok} />
        {mode === "consult" && (
          <CitationPanel
            citations={
              proceeding?.citations?.length
                ? [...(opinion?.citations ?? []), ...proceeding.citations].reduce(
                    (acc, c, i, arr) =>
                      i === arr.findIndex((x) => x.statute_id === c.statute_id) ? [...acc, c] : acc,
                    [] as typeof proceeding.citations
                  )
                : opinion?.citations ?? result?.citations ?? graph?.citations ?? []
            }
          />
        )}
        {mode === "contract" && contractResult && (
          <CitationPanel citations={contractResult.citations} />
        )}
        {mode === "cases" && (
          <div className="card p-5 text-xs leading-5 text-fg-subtle">
            类案参考的数据源为脱敏示例裁判文书（开发种子）。正式版接入官方公开裁判文书渠道，
            入库前统一做隐私脱敏（身份证/手机/住址）。
          </div>
        )}
      </div>
      </div>

      {/* 底部全局免责声明（各输出区另有分项提示） */}
      <LegalDisclaimer />
    </div>
  );
}
