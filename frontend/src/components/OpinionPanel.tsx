"use client";

import type { OpinionResponse } from "@/lib/api";
import OpinionView from "@/components/OpinionView";
import FactPanel from "@/components/FactPanel";
import { SkeletonCard } from "@/components/Skeleton";

/**
 * 法律意见书面板容器：三态齐全（加载中 / 空态 / 报错）+ 成功态（五段分栏 + 事实卡）。
 *
 * - 本页纸感容器：dt-paper 底 / 圆角 16 / 内边距 48 / max-width 860 居中；
 *   与深色外壳交界用 contract-hairline 阴影 + 1px dt-rule 淡边（禁白色亮边框）。
 * - 加载中：SkeletonCard 组合 + 诚实提示（通常 10–30 秒），不做分步进度假象；
 * - 空态：纸面内提示入口，可直接点击生成；
 * - 报错：role=alert 状态条 + 重试按钮；
 * - 成功：OpinionView（五段分栏，透明内容区）+ FactPanel（四类事实卡，玻璃卡浮于纸面）。
 *
 * 限制提示段由 OpinionView 常驻渲染，不受三态影响。
 */

/** 纸感容器（与外壳交界：hairline 阴影 + 1px dt-rule，无亮白边）。 */
const PAPER =
  "mx-auto w-full max-w-[860px] rounded-contract-lg bg-dt-paper p-c-48 shadow-contract-hairline ring-1 ring-dt-rule";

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
      <div
        aria-busy="true"
        aria-live="polite"
        data-testid="opinion-loading"
        className={PAPER}
      >
        <span className="sr-only">法律意见书生成中</span>
        {/* 骨架占位（复用 Skeleton 本体，不做分步进度假象） */}
        <div className="space-y-c-16">
          <div className="flex items-center gap-c-8">
            <h2 className="text-contract-h1 font-dt-serif text-fg">法律意见书（五段式）</h2>
            <span className="sr-only" data-testid="opinion-loading-spinner" aria-hidden />
          </div>
          <SkeletonCard lines={5} />
          {/* 诚实提示：说明真实耗时区间，不伪造「检索→推理→校验」三段进度 */}
          <p
            data-testid="opinion-loading-hint"
            className="text-contract-caption font-dt-sans text-dt-ink-muted"
          >
            正在生成法律意见书，通常需要 10–30 秒，请稍候。
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <section aria-label="法律意见书" data-testid="opinion-error" className={PAPER}>
        <h2 className="text-contract-h1 font-dt-serif text-fg">法律意见书（五段式）</h2>
        <p
          role="alert"
          className="mt-c-16 rounded-contract-md border-l-2 border-danger bg-danger/10 py-c-8 pl-c-16 pr-c-12 text-contract-body font-dt-sans text-danger"
        >
          {error}
        </p>
        {onGenerate && (
          <button
            type="button"
            className="btn btn-ghost mt-c-16"
            onClick={onGenerate}
            disabled={!hasInput}
          >
            重试生成
          </button>
        )}
      </section>
    );
  }

  if (!opinion) {
    return (
      <section aria-label="法律意见书" data-testid="opinion-empty" className={PAPER}>
        <h2 className="text-contract-h1 font-dt-serif text-fg">法律意见书（五段式）</h2>
        <p className="mt-c-8 text-contract-body font-dt-sans text-dt-ink-muted">
          尚未生成意见书。点击上方「生成法律意见书」，按固定五段输出：
          <span className="text-dt-accent">事实认定 / 法律适用 / 风险等级 / 行动建议 / 限制提示</span>
          。
        </p>
        {onGenerate && (
          <button
            type="button"
            className="btn btn-primary mt-c-16"
            onClick={onGenerate}
            disabled={!hasInput}
            aria-label="空态入口：生成五段式意见书"
          >
            生成五段式意见书
          </button>
        )}
        {!hasInput && (
          <p className="mt-c-8 text-contract-caption font-dt-sans text-dt-ink-muted">
            请先在上方填写案情描述或选择场景问卷。
          </p>
        )}
      </section>
    );
  }

  return (
    <div data-testid="opinion-result" className={PAPER}>
      <OpinionView opinion={opinion} />
      {/* 事实卡：OpinionView 透明内容区之下，玻璃卡浮于同一纸面（FactPanel 本体不改） */}
      <div className="mt-c-16">
        <FactPanel factSet={opinion.fact_set} />
      </div>
    </div>
  );
}
