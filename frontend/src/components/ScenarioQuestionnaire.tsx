"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Loader2, Sparkles } from "lucide-react";
import ScenarioIcon from "@/components/ScenarioIcon";
import LegalDisclaimer from "@/components/LegalDisclaimer";
import {
  buildScenarioSummary,
  SCENARIO_STEPS,
  toBackendSteps,
  type Scenario,
} from "@/config/scenarios";
import type { CaseSummary, QuestionnaireIssue, StepAnswer } from "@/lib/api";

/**
 * 场景分步问卷：把生活场景的零散信息收集成结构化案情摘要。
 *
 * - 一次一个问题，底部「上一步 / 下一步」推进，右上角进度与步数提示；
 * - 必填项未填时下一步禁用并给出原因（不静默跳过）；
 * - 最后一步生成结构化摘要，回传给调用方预填提问框 —— 用户仍可自由修改后再发送；
 * - 接通后端 /api/questionnaire：提供 onSubmitAll 时末步整卷提交，服务端字段级
 *   校验失败（422）定位到出错步骤提示；成功用服务端聚合摘要预填，网络错误降级本地摘要；
 * - 底部免责常驻（全站固定口径，不可关闭）。
 */
export default function ScenarioQuestionnaire({
  scenario,
  onBack,
  onComplete,
  onSubmitAll,
}: {
  scenario: Scenario;
  onBack: () => void;
  /** 末步完成：传本地/服务端摘要 narrative；caseSummary 为服务端聚合摘要（未接通时为 null）。 */
  onComplete: (summary: string, caseSummary?: CaseSummary | null) => void;
  /** 可选：末步整卷提交后端校验+摘要。提供时走服务端；否则用本地摘要（现状）。 */
  onSubmitAll?: (
    steps: StepAnswer[]
  ) => Promise<
    | { ok: true; summary: CaseSummary }
    | { ok: false; issues: QuestionnaireIssue[] }
  >;
}) {
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Record<string, string>>({});
  const [serverIssues, setServerIssues] = useState<QuestionnaireIssue[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const fields = scenario.fields;
  const field = fields[step];
  const isLast = step === fields.length - 1;
  const current = values[field.key] ?? "";
  const missingRequired = Boolean(field.required) && current.trim().length === 0;

  /** 前端字段 key → 后端 step_id 的权威分组（与后端注册表对齐；未知场景兜底单步）。 */
  const stepGroups = useMemo(
    () =>
      SCENARIO_STEPS[scenario.id] ??
      [{ step_id: "S1", fieldKeys: scenario.fields.map((f) => f.key) }],
    [scenario.id, scenario.fields]
  );
  const currentStepId = stepGroups[step]?.step_id ?? "";

  /** 当前步骤 + 当前字段命中的服务端 422 错误（step_id + field_id 定位）。 */
  const stepIssues = useMemo(
    () =>
      serverIssues.filter((i) => i.step_id === currentStepId && i.field_id === field.key),
    [serverIssues, currentStepId, field.key]
  );

  const progress = useMemo(
    () => Math.round(((step + 1) / fields.length) * 100),
    [step, fields.length]
  );

  function stepIndexForField(stepId: string, fieldId: string): number {
    // 命中后端 422 的分组 → 定位到该分组「首个字段」在平铺 fields 中的下标（setStep 期望字段下标）
    const group = stepGroups.find(
      (s) => s.step_id === stepId && s.fieldKeys.includes(fieldId)
    );
    if (!group) return -1;
    const anchor = group.fieldKeys[0];
    return fields.findIndex((f) => f.key === anchor);
  }

  function setValue(v: string) {
    setValues((prev) => ({ ...prev, [field.key]: v }));
    // 用户在出错字段上再次作答 → 清除该字段本步骤残留的服务端错误提示
    setServerIssues((prev) =>
      prev.filter((i) => !(i.field_id === field.key && i.step_id === currentStepId))
    );
  }

  function goNext() {
    if (missingRequired) return;
    if (isLast) {
      void complete();
      return;
    }
    setStep((s) => Math.min(s + 1, fields.length - 1));
  }

  async function complete() {
    const steps = toBackendSteps(scenario, values);
    if (onSubmitAll) {
      setSubmitting(true);
      setServerIssues([]);
      try {
        const res = await onSubmitAll(steps);
        if (res.ok) {
          // 成功：用服务端聚合摘要预填（narrative 来自后端，与事实板/意见书口径一致）
          onComplete(res.summary.narrative, res.summary);
          return;
        }
        // 422 字段级错误：定位到出错步骤提示，回退到该步骤（不静默跳过）
        setServerIssues(res.issues);
        const first = res.issues[0];
        if (first) {
          const idx = stepIndexForField(first.step_id, first.field_id);
          if (idx >= 0) setStep(idx);
        }
      } catch {
        // 网络/注入等非校验错误 → 降级本地摘要（不回归既有链路）
        onComplete(buildScenarioSummary(scenario, values), null);
      } finally {
        setSubmitting(false);
      }
      return;
    }
    // 未接通后端：本地摘要（现状行为，保住既有测试）
    onComplete(buildScenarioSummary(scenario, values), null);
  }

  function goBack() {
    if (step === 0) {
      onBack();
      return;
    }
    setStep((s) => Math.max(s - 1, 0));
  }

  return (
    <section
      className="card p-5"
      aria-label={`${scenario.name} 情况问卷`}
      data-testid="scenario-questionnaire"
      aria-busy={submitting || undefined}
    >
      <header className="flex flex-wrap items-center gap-2">
        <span className="neu-inset flex h-9 w-9 items-center justify-center rounded-xl text-accent-soft">
          <ScenarioIcon name={scenario.icon} size={18} />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-fg">{scenario.name} · 情况问卷</h3>
          <p className="text-xs text-fg-subtle">
            第 {step + 1} / {fields.length} 步 · 填完自动生成案情摘要，可修改后再发送
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost ml-auto min-h-[44px] px-3 py-1.5 text-xs"
          onClick={onBack}
          aria-label="退出问卷，返回场景列表"
        >
          <ArrowLeft size={14} aria-hidden /> 退出
        </button>
      </header>

      {/* 进度条 */}
      <div
        className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[rgb(var(--c-surface-hover))]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        aria-label="问卷进度"
      >
        <div
          className="h-full rounded-full bg-[rgb(var(--c-accent))] transition-[width] duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* 服务端字段级校验错误（422 定位到本步骤本字段） */}
      {stepIssues.length > 0 && (
        <div
          className="mt-4 rounded-lg border border-danger/40 bg-danger/10 p-3 text-xs text-dt-ink"
          role="alert"
          data-testid="questionnaire-step-issues"
        >
          <p className="font-medium">本步存在未通过校验的项：</p>
          <ul className="mt-1 list-disc pl-4">
            {stepIssues.map((i) => (
              <li key={`${i.step_id}-${i.field_id}-${i.code}`}>{i.message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 当前问题 */}
      <div className="mt-5">
        <label
          className="block text-sm font-medium text-fg"
          htmlFor={`scenario-field-${field.key}`}
        >
          {field.label}
          {field.required && <span className="ml-1 text-dt-danger">*</span>}
        </label>
        {field.hint && <p className="mt-1 text-xs text-fg-subtle">{field.hint}</p>}

        <div className="mt-2">
          {field.type === "textarea" ? (
            <textarea
              id={`scenario-field-${field.key}`}
              className="textarea h-24 resize-y"
              placeholder={field.placeholder}
              value={current}
              onChange={(e) => setValue(e.target.value)}
            />
          ) : field.type === "select" ? (
            <select
              id={`scenario-field-${field.key}`}
              className="select"
              value={current}
              onChange={(e) => setValue(e.target.value)}
            >
              <option value="">请选择…</option>
              {field.options?.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={`scenario-field-${field.key}`}
              className="input"
              type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"}
              placeholder={field.placeholder}
              value={current}
              onChange={(e) => setValue(e.target.value)}
            />
          )}
        </div>

        {missingRequired && (
          <p className="mt-2 text-xs text-dt-ink" role="alert">
            这一项是必填的，填完才能继续。
          </p>
        )}
      </div>

      {/* 底部操作 */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-ghost min-h-[44px]"
          onClick={goBack}
          aria-label={step === 0 ? "返回场景列表" : "上一步"}
        >
          <ArrowLeft size={15} aria-hidden /> {step === 0 ? "返回场景列表" : "上一步"}
        </button>
        <button
          type="button"
          className="btn btn-primary ml-auto min-h-[44px]"
          onClick={goNext}
          disabled={missingRequired || submitting}
          aria-label={isLast ? "生成案情摘要" : "下一步"}
        >
          {submitting ? (
            <Loader2 size={15} className="animate-spin" aria-hidden />
          ) : isLast ? (
            <Sparkles size={15} aria-hidden />
          ) : null}
          {submitting ? "整理中…" : isLast ? "生成案情摘要" : "下一步"}
          {isLast && !submitting ? <ArrowRight size={15} aria-hidden /> : null}
        </button>
      </div>

      {/* 已填要点回显 */}
      <div className="mt-4 border-t border-line pt-3">
        <p className="flex items-center gap-1.5 text-xs font-medium text-fg-muted">
          <Check size={13} aria-hidden /> 已填写要点
        </p>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {fields
            .filter((f) => (values[f.key] ?? "").trim().length > 0)
            .map((f) => (
              <li key={f.key} className="chip border border-line text-fg-subtle">
                {f.label}：{values[f.key]}
              </li>
            ))}
          {fields.every((f) => (values[f.key] ?? "").trim().length === 0) && (
            <li className="text-xs text-fg-subtle">尚未填写任何内容</li>
          )}
        </ul>
      </div>

      {/* 免责常驻（全站固定口径，不可关闭） */}
      <LegalDisclaimer className="mt-4" />
    </section>
  );
}
