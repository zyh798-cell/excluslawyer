"use client";

import { useState } from "react";
import type {
  Citation,
  LimitationPeriod,
  ProceedingRoute,
  ProceedingRouteStatus,
  RouteGuidance,
} from "@/lib/api";
import LegalDisclaimer from "@/components/LegalDisclaimer";
import { SkeletonCard } from "@/components/Skeleton";

/**
 * 程序路径指引面板（P0 普通人友好层）：协商/调解/商事仲裁/劳动仲裁/诉讼。
 *
 * 展示口径（对齐任务红线）：
 * - 推荐路径按 recommended 排序置顶，附排序理由（仅基于已确认事实）；
 * - 各路径展示适用条件 / 前置程序 / 时效提示 / 通常材料 / 权衡；
 * - 不可行（not_recommended）与待核实（needs_verify）路径明确区分（色令牌）；
 * - 时效/期限条目可点击溯源到官源法条（verified=true 才挂上法条，否则标「待核实」）；
 * - 前置条件缺失（blocked_prerequisites）与待核实事实（to_verify_items）独立提示；
 * - 三态：加载中 / 空态 / 报错重试；免责全站固定口径常驻不可关闭。
 */

const STATUS_META: Record<ProceedingRouteStatus, { label: string; cls: string; dot: string }> = {
  available: { label: "可走", cls: "bg-ok/15 text-dt-ink", dot: "bg-ok" },
  needs_verify: { label: "待核实", cls: "bg-warn/15 text-dt-ink", dot: "bg-warn" },
  not_recommended: { label: "不推荐", cls: "bg-danger/15 text-dt-ink", dot: "bg-danger" },
};

/** 单条时效/期限：挂官源法条（verified）可展开溯源；未挂上标「待核实，未挂法条」。 */
function PeriodRow({
  period,
  citation,
}: {
  period: LimitationPeriod;
  citation: Citation | undefined;
}) {
  const [open, setOpen] = useState(false);
  if (!period.verified) {
    return (
      <li className="rounded-lg border border-warn/30 bg-warn/5 px-3 py-2">
        <p className="flex flex-wrap items-center gap-1.5 text-xs leading-6 text-fg-muted">
          <span className="chip bg-warn/15 text-dt-ink">待核实</span>
          <span className="font-medium text-fg">{period.period_type || "期限"}</span>
          {period.statute_ref && <span className="text-fg-subtle">· {period.statute_ref}</span>}
          {period.duration && <span className="text-fg-subtle">· {period.duration}</span>}
        </p>
        <p className="mt-1 text-[11px] leading-5 text-fg-subtle">
          该期限未挂上现行有效官源法条，仅供参考，使用前请核实。
        </p>
      </li>
    );
  }
  const c = citation;
  return (
    <li className="rounded-lg border border-line bg-surface-sunken/40 px-3 py-2">
      <div className="flex flex-wrap items-center gap-1.5 text-xs leading-6 text-fg-muted">
        <span className="chip bg-ok/15 text-dt-ink">已挂法条</span>
        <span className="font-medium text-fg">{period.period_type || "期限"}</span>
        {period.duration && <span className="text-fg-subtle">· {period.duration}</span>}
        {c && (
          <button
            type="button"
            className="chip border border-line text-accent-soft underline decoration-dotted"
            aria-expanded={open}
            aria-label={`溯源法条 ${period.statute_ref || c.statute_id}`}
            onClick={() => setOpen((v) => !v)}
          >
            {period.statute_ref || c.law_title}
          </button>
        )}
      </div>
      {open && c && (
        <div className="mt-2 rounded-lg border border-line bg-surface-base p-2.5">
          <p className="text-xs font-medium text-fg">
            《{c.law_title}》{c.article_no}
            {c.effective_status !== "effective" && `（${c.effective_status}）`}
          </p>
          <p className="mt-1 text-xs leading-5 text-fg-muted">{c.text}</p>
          {c.source_url && (
            <a
              href={c.source_url}
              target="_blank"
              rel="noreferrer"
              className="mt-1.5 inline-block text-[11px] text-accent-soft underline"
            >
              官源出处：{c.source_url}
            </a>
          )}
        </div>
      )}
    </li>
  );
}

/** 单条路径卡：状态令牌 + 推荐标记 + 前置/条件/时效/材料/权衡 + 说明 */
function RouteCard({
  route,
  recommended,
  reason,
  citationById,
}: {
  route: ProceedingRoute;
  recommended: boolean;
  reason?: string;
  citationById: Map<string, Citation>;
}) {
  const meta = STATUS_META[route.status];
  return (
    <li className="rounded-lg border border-line border-l-4 border-l-accent bg-surface-raised/40 p-3.5">
      <p className="flex flex-wrap items-center gap-1.5 text-sm">
        <span className="font-semibold text-fg">{route.name}</span>
        <span className="chip border border-line font-mono text-fg-subtle">{route.type}</span>
        <span className={`chip ${meta.cls}`}>
          <span className={`mr-1 inline-block h-2 w-2 rounded-full ${meta.dot}`} aria-hidden />
          {meta.label}
        </span>
        {recommended && <span className="chip bg-accent/15 text-accent-soft">推荐</span>}
      </p>

      {recommended && reason && (
        <p className="mt-1.5 text-xs leading-5 text-fg-muted">推荐依据：{reason}</p>
      )}

      {route.prerequisites.length > 0 && (
        <div className="mt-2.5">
          <p className="text-xs font-medium text-fg">前置程序</p>
          <ul className="mt-1 space-y-0.5">
            {route.prerequisites.map((p, i) => (
              <li key={i} className="text-xs leading-5 text-fg-muted">· {p}</li>
            ))}
          </ul>
        </div>
      )}

      {route.conditions.length > 0 && (
        <div className="mt-2.5">
          <p className="text-xs font-medium text-fg">适用条件</p>
          <ul className="mt-1 space-y-0.5">
            {route.conditions.map((p, i) => (
              <li key={i} className="text-xs leading-5 text-fg-muted">· {p}</li>
            ))}
          </ul>
        </div>
      )}

      {route.limitation_periods.length > 0 && (
        <div className="mt-2.5">
          <p className="text-xs font-medium text-fg">时效与期限</p>
          <ul className="mt-1 space-y-1.5">
            {route.limitation_periods.map((p, i) => (
              <PeriodRow
                key={i}
                period={p}
                citation={p.citation_id ? citationById.get(p.citation_id) : undefined}
              />
            ))}
          </ul>
        </div>
      )}

      {route.materials.length > 0 && (
        <div className="mt-2.5">
          <p className="text-xs font-medium text-fg">通常材料（仅作提示，不替代个案取证）</p>
          <ul className="mt-1 space-y-0.5">
            {route.materials.map((m, i) => (
              <li key={i} className="text-xs leading-5 text-fg-subtle">· {m}</li>
            ))}
          </ul>
        </div>
      )}

      {route.tradeoffs.length > 0 && (
        <div className="mt-2.5">
          <p className="text-xs font-medium text-fg">成本与权衡</p>
          <ul className="mt-1 space-y-0.5">
            {route.tradeoffs.map((t, i) => (
              <li key={i} className="text-xs leading-5 text-fg-muted">· {t}</li>
            ))}
          </ul>
        </div>
      )}

      {route.note && (
        <p className="mt-2.5 rounded-lg border border-line bg-surface-sunken/50 px-2.5 py-1.5 text-[11px] leading-5 text-fg-subtle">
          说明：{route.note}
        </p>
      )}
    </li>
  );
}

export default function ProceedingRoutesPanel({
  guidance,
  loading = false,
  error = "",
  hasInput = false,
  onRetry,
}: {
  guidance: RouteGuidance | null;
  loading?: boolean;
  error?: string;
  hasInput?: boolean;
  onRetry?: () => void;
}) {
  if (loading) {
    return (
      <div aria-busy="true" aria-live="polite" data-testid="proceeding-loading">
        <span className="sr-only">程序路径指引生成中</span>
        <SkeletonCard lines={4} />
      </div>
    );
  }

  if (error) {
    return (
      <section className="card p-5" aria-label="程序路径指引" data-testid="proceeding-error">
        <h2 className="text-base font-semibold text-fg">程序路径指引</h2>
        <p
          className="mt-3 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-dt-ink"
          role="alert"
        >
          {error}
        </p>
        {onRetry && (
          <button type="button" className="btn btn-ghost mt-3" onClick={onRetry}>
            重试生成
          </button>
        )}
      </section>
    );
  }

  if (!guidance) {
    return (
      <section className="card p-5" aria-label="程序路径指引" data-testid="proceeding-empty">
        <h2 className="text-base font-semibold text-fg">程序路径指引</h2>
        <p className="mt-2 text-sm leading-6 text-fg-muted">
          尚未生成程序路径指引。可走
          <span className="text-accent-soft">协商 / 调解 / 商事仲裁 / 劳动仲裁 / 诉讼</span>
          路径，并标注前置程序与时效提示。
        </p>
        {onRetry && (
          <button
            type="button"
            className="btn btn-primary mt-3"
            onClick={onRetry}
            disabled={!hasInput}
            aria-label="生成程序路径指引"
          >
            生成程序路径指引
          </button>
        )}
        {!hasInput && (
          <p className="mt-2 text-xs text-fg-subtle">请先在上方填写案情描述或选择场景问卷。</p>
        )}
      </section>
    );
  }

  const citationById = new Map(guidance.citations.map((c) => [c.statute_id, c]));
  const recSet = new Set(guidance.recommended);
  const reasonOf = (rid: string) => guidance.recommendation_reasons[rid];
  // 推荐路径置顶（按 recommended 顺序），其余路径按原顺序跟在后面
  const ordered: string[] = [
    ...guidance.recommended,
    ...guidance.routes.map((r) => r.route_id).filter((id) => !recSet.has(id)),
  ];
  const byId = new Map(guidance.routes.map((r) => [r.route_id, r]));
  const shown = ordered.map((id) => byId.get(id)).filter(Boolean) as ProceedingRoute[];

  return (
    <div data-testid="proceeding-result">
      <section className="card p-5" aria-label="程序路径指引">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold text-fg">程序路径指引</h2>
          <span className="chip border border-line text-fg-muted">
            法域：{guidance.jurisdiction}
          </span>
          <span className="chip border border-line text-fg-muted">
            路径 × {guidance.routes.length}
          </span>
          {guidance.demo_note && <span className="chip bg-warn/15 text-dt-ink">规则生成</span>}
        </div>

        {guidance.demo_note && (
          <p className="mb-3 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-xs leading-5 text-fg-muted">
            {guidance.demo_note}
          </p>
        )}

        {/* 缺失前置条件（需先满足才能走对应路径） */}
        {guidance.blocked_prerequisites.length > 0 && (
          <div className="mb-4 rounded-lg border border-danger/30 bg-danger/5 p-3">
            <p className="text-xs font-semibold text-dt-ink">前置条件缺失（需先满足）</p>
            <ul className="mt-1.5 space-y-1">
              {guidance.blocked_prerequisites.map((b, i) => (
                <li key={i} className="text-xs leading-5 text-fg-muted">· {b}</li>
              ))}
            </ul>
          </div>
        )}

        {/* 路径清单：推荐置顶 */}
        <ul className="space-y-3" data-testid="proceeding-routes">
          {shown.map((r) => (
            <RouteCard
              key={r.route_id}
              route={r}
              recommended={recSet.has(r.route_id)}
              reason={reasonOf(r.route_id)}
              citationById={citationById}
            />
          ))}
          {shown.length === 0 && (
            <li className="text-xs text-fg-subtle">（当前法域/场景暂无可展示路径，请补充案情）</li>
          )}
        </ul>

        {/* 待核实事实/缺失事实（不作推荐依据，仅提示） */}
        {guidance.to_verify_items.length > 0 && (
          <div className="mt-4 rounded-lg border border-line border-l-4 border-l-warn bg-surface-raised/40 p-3.5">
            <p className="text-sm font-semibold text-accent-soft">待核实事项（仅作线索，不作推荐依据）</p>
            <ul className="mt-1.5 space-y-0.5">
              {guidance.to_verify_items.map((t, i) => (
                <li key={i} className="text-xs leading-5 text-fg-muted">· {t}</li>
              ))}
            </ul>
          </div>
        )}

        {/* 限制提示：常驻、不可关闭（全站固定免责口径） */}
        <div className="mt-4">
          <LegalDisclaimer />
        </div>
      </section>
    </div>
  );
}
