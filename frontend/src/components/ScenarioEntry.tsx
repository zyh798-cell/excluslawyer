"use client";

import { useState } from "react";
import { Check, Sparkles } from "lucide-react";
import ScenarioGrid from "@/components/ScenarioGrid";
import ScenarioQuestionnaire from "@/components/ScenarioQuestionnaire";
import { Skeleton } from "@/components/Skeleton";
import { showToast } from "@/components/Toast";
import type { JurisdictionCode, Scenario } from "@/config/scenarios";
import {
  submitScenarioAnswers,
  type CaseSummary,
  type QuestionnaireIssue,
  type StepAnswer,
} from "@/lib/api";
/**
 * 场景化入口（普通人友好层 P0）。
 *
 * 流程：场景卡片 → 分步问卷 → 末步整卷提交后端 /api/questionnaire/submit（字段级
 * 校验 + 摘要聚合 + fact_board 投影）→ 服务端摘要预填提问框（用户可再编辑）。
 * 提交失败（422）回退到出错步骤做字段级提示；网络错误降级本地摘要（不回归既有链路）。
 */
export default function ScenarioEntry({
  jurisdiction,
  onJurisdictionChange,
  onSummary,
}: {
  jurisdiction: JurisdictionCode;
  onJurisdictionChange: (j: JurisdictionCode) => void;
  /** 问卷完成：narrative 预填提问框；caseSummary 为服务端聚合摘要（可投事实板/意见书）。 */
  onSummary: (
    summary: string,
    scenario: Scenario,
    caseSummary?: CaseSummary | null
  ) => void;
}) {
  const [active, setActive] = useState<Scenario | null>(null);
  const [done, setDone] = useState<{ scenario: Scenario; summary: string } | null>(null);
  const [generating, setGenerating] = useState(false);

  function selectScenario(s: Scenario) {
    setDone(null);
    setActive(s);
    // 场景若与当前法域不匹配，自动切到该场景关联的第一个法域（普通人不需要懂法域差异）
    if (!s.jurisdictions.includes(jurisdiction)) {
      onJurisdictionChange(s.jurisdictions[0]);
    }
  }

  /** 末步整卷提交：后端字段级校验 + 摘要聚合（422 返回 issues 不抛错）。 */
  async function handleSubmitAll(
    steps: StepAnswer[]
  ): Promise<
    | { ok: true; summary: CaseSummary }
    | { ok: false; issues: QuestionnaireIssue[] }
  > {
    if (!active) throw new Error("未选择场景");
    const res = await submitScenarioAnswers({
      scenarioId: active.id,
      jurisdiction,
      steps,
      submitAll: true,
      sessionId: active.id,
    });
    if (res.ok) {
      if (res.data.summary) return { ok: true, summary: res.data.summary };
      // 校验通过但整卷未提交摘要（submit_all=false 语义），无字段错误
      return { ok: false, issues: [] };
    }
    // 422：后端返回字段级 issues（不抛错），定位到出错步骤提示
    return { ok: false, issues: res.issues ?? [] };
  }

  async function complete(summary: string, caseSummary?: CaseSummary | null) {
    if (!active) return;
    setGenerating(true);
    // 摘要生成后微任务让「整理中」骨架可见，避免预填跳变突兀
    await Promise.resolve();
    setGenerating(false);
    setDone({ scenario: active, summary });
    setActive(null);
    onSummary(summary, active, caseSummary ?? null);
    showToast("案情摘要已填入提问框，可修改后再发送", "ok");
  }

  return (
    <div className="flex flex-col gap-4">
      {!active && (
        <section className="card p-5" aria-label="生活场景选择">
          <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-base font-semibold text-fg">不知道从哪问起？选一个常见场景</h2>
            <p className="text-xs text-fg-subtle">
              选场景后按提示填几步，案情摘要会自动填进提问框；也可以直接在下方面板自由提问。
            </p>
          </header>
          <div className="mt-4">
            <ScenarioGrid onSelect={selectScenario} activeJurisdiction={jurisdiction} />
          </div>
        </section>
      )}

      {active && (
        <ScenarioQuestionnaire
          scenario={active}
          onBack={() => setActive(null)}
          onComplete={complete}
          onSubmitAll={handleSubmitAll}
        />
      )}

      {generating && (
        <div className="card p-4" aria-busy="true" aria-live="polite">
          <span className="sr-only">正在整理案情摘要</span>
          <Skeleton className="h-4 w-1/3" />
          <div className="mt-3 space-y-2">
            <Skeleton className="h-3.5" style={{ width: "88%" }} />
            <Skeleton className="h-3.5" style={{ width: "72%" }} />
          </div>
        </div>
      )}

      {done && !active && (
        <div className="card flex flex-wrap items-center gap-2 p-4 text-xs" role="status">
          <Check size={15} className="text-ok" aria-hidden />
          <span className="text-fg-muted">
            已按「{done.scenario.name}」整理案情摘要并填入提问框，可直接修改后发送。
          </span>
          <button
            type="button"
            className="btn btn-ghost ml-auto min-h-[44px] px-3 py-1.5"
            onClick={() => selectScenario(done.scenario)}
            aria-label="重新填写该场景问卷"
          >
            <Sparkles size={13} aria-hidden /> 重新填写
          </button>
        </div>
      )}
    </div>
  );
}

