"use client";

import type { OpinionResponse } from "@/lib/api";
import OpinionView from "@/components/OpinionView";
import FactPanel from "@/components/FactPanel";
import { SkeletonCard } from "@/components/Skeleton";

/**
 * 法律意见书面板容器：三态齐全（加载中 / 空态 / 报错）+ 成功态（五段分栏）。
 *
 * - 加载中：骨架屏（aria-busy），不阻断布局
 * - 空态：提示入口，可直接点击生成
 * - 报错：role=alert 红条 + 重试按钮
 * - 成功：OpinionView（五段分栏）+ FactPanel（四类事实）
 *
 * 限制提示段由 OpinionView 常驻渲染，不受三态影响。
 */
export default function OpinionPanel({
  opinion,
  loading = false,
  error = "",
  hasInput = false,
  onGenerate,
}: {
  opinion: OpinionResponse | null;
  loading?: boolean;
  error?: string;
  hasInput?: boolean;
  onGenerate?: () => void;
}) {
  if (loading) {
    return (
      <div aria-busy="true" aria-live="polite" data-testid="opinion-loading">
        <span className="sr-only">法律意见书生成中</span>
        <SkeletonCard lines={5} />
      </div>
    );
  }

  if (error) {
    return (
      <section className="card p-5" aria-label="法律意见书" data-testid="opinion-error">
        <h2 className="text-base font-semibold text-fg">法律意见书（五段式）</h2>
        <p className="mt-3 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
          {error}
        </p>
        {onGenerate && (
          <button type="button" className="btn btn-ghost mt-3" onClick={onGenerate} disabled={!hasInput}>
            重试生成
          </button>
        )}
      </section>
    );
  }

  if (!opinion) {
    return (
      <section className="card p-5" aria-label="法律意见书" data-testid="opinion-empty">
        <h2 className="text-base font-semibold text-fg">法律意见书（五段式）</h2>
        <p className="mt-2 text-sm leading-6 text-fg-muted">
          尚未生成意见书。点击上方「生成法律意见书」，按固定五段输出：
          <span className="text-accent-soft">事实认定 / 法律适用 / 风险等级 / 行动建议 / 限制提示</span>
          。
        </p>
        {onGenerate && (
          <button
            type="button"
            className="btn btn-primary mt-3"
            onClick={onGenerate}
            disabled={!hasInput}
            aria-label="空态入口：生成五段式意见书"
          >
            生成五段式意见书
          </button>
        )}
        {!hasInput && (
          <p className="mt-2 text-xs text-fg-subtle">请先在上方填写案情描述或选择场景问卷。</p>
        )}
      </section>
    );
  }

  return (
    <div data-testid="opinion-result">
      <OpinionView opinion={opinion} />
      <FactPanel factSet={opinion.fact_set} />
    </div>
  );
}
