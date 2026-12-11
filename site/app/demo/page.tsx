"use client";

import { useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import {
  confirmedBoard,
  factBoard,
  opinion,
  questionnaire,
  routes,
  transition,
  type SnapshotMeta,
} from "@/lib/cases";
import { BASE_PATH as BASE, DEMO_MODE, DEMO_MODE_TEXT } from "@/lib/site-config";

const STEPS = ["问卷", "事实确认", "意见书", "程序路径", "完成"] as const;

interface Item {
  title: string;
  chip: string;
  description: string;
  meta: string;
  tone?: "accent" | "success" | "warn" | "danger" | "muted";
}

const CHIP_BASE =
  "inline-flex shrink-0 items-center rounded-contract-xs border border-dt-rule px-c-8 py-c-4 font-dt-mono text-contract-caption";
// 小字一律用 dt-ink（亮色下 accent/warn 作文字仅 2.6/3.0:1，不达 AA）；
// 语义由左侧 2px 契约色竖条承载，不新增任何色值。
const TONE: Record<NonNullable<Item["tone"]>, string> = {
  accent: "border-l-2 border-l-dt-accent text-dt-ink",
  success: "border-l-2 border-l-dt-success text-dt-ink",
  warn: "border-l-2 border-l-dt-warn text-dt-ink",
  danger: "border-l-2 border-l-dt-danger text-dt-ink",
  muted: "text-dt-ink-muted",
};

function statusTone(status: string): Item["tone"] {
  if (status === "confirmed" || status === "available") return "success";
  if (status === "pending" || status === "to_verify" || status === "待核实") return "warn";
  if (status === "blocked") return "danger";
  return "muted";
}

function SnapshotCaption({ meta }: { meta: SnapshotMeta }) {
  return (
    <p className="break-all text-right font-dt-mono text-contract-caption text-dt-ink-muted">
      SNAPSHOT · {meta.endpoint} · captured {meta.captured_at.slice(0, 10)}
    </p>
  );
}

function SnapshotFrame({
  title,
  params,
  subtitle,
  lead,
  meta,
  items,
  bottom,
}: {
  title: string;
  params: string;
  subtitle: string;
  /** 咨询问题原文：独立展示，不计入事实与任何计数。 */
  lead?: string;
  meta: SnapshotMeta;
  items: Item[];
  bottom: string;
}) {
  return (
    <section className="rounded-contract-lg border border-dt-rule bg-dt-paper-raised p-c-24 shadow-contract-hairline">
      <SnapshotCaption meta={meta} />
      <div className="mt-c-16 flex flex-col gap-c-8 border-b border-dt-rule pb-c-16 md:flex-row md:items-baseline md:justify-between">
        <h2 className="font-dt-serif text-contract-h2 text-dt-ink">{title}</h2>
        <p className="font-dt-mono text-contract-caption text-dt-ink">{params}</p>
      </div>
      <p className="mt-c-16 text-contract-body text-dt-ink-muted">{subtitle}</p>
      {lead ? (
        <div className="mt-c-24 border-l-2 border-dt-rule pl-c-16">
          <p className="font-dt-mono text-contract-caption uppercase tracking-widest text-dt-ink-muted">
            咨询问题
          </p>
          <p className="mt-c-8 text-contract-body leading-[1.8] text-dt-ink">{lead}</p>
        </div>
      ) : null}
      <ul className="mt-c-24 border-t border-dt-rule">
        {items.map((item, idx) => (
          <li key={`${item.title}-${idx}`} className="border-b border-dt-rule py-c-16">
            <div className="flex flex-wrap items-center gap-c-12">
              <span className="text-contract-body text-dt-ink">{item.title}</span>
              <span className={`${CHIP_BASE} ${TONE[item.tone ?? "muted"]}`}>{item.chip}</span>
            </div>
            <p className="mt-c-8 whitespace-pre-line text-contract-caption text-dt-ink">{item.description}</p>
            <p className="mt-c-8 font-dt-mono text-contract-caption text-dt-ink-muted">{item.meta}</p>
          </li>
        ))}
      </ul>
      <p className="mt-c-24 border-t border-dt-rule pt-c-16 font-dt-mono text-contract-caption uppercase tracking-widest text-dt-ink-muted">
        {bottom}
      </p>
    </section>
  );
}

function QuestionnaireView() {
  const items: Item[] = questionnaire.definition.steps.map((step) => ({
    title: step.title,
    chip: step.step_id,
    description: step.fields.map((f) => `${f.label}（${f.type}）`).join(" · "),
    meta: `字段 ${step.fields.length} · 必填 ${step.fields.filter((f) => f.required).length}`,
    tone: "accent",
  }));
  return (
    <SnapshotFrame
      title="分步问卷"
      params={`scenario_id=${questionnaire.definition.scenario_id} · jurisdiction=${questionnaire.definition.jurisdiction} · valid=${questionnaire.submit.valid}`}
      subtitle={questionnaire.definition.ask_prompt ?? "按步骤采集事实，不脑补缺项。"}
      meta={questionnaire._meta}
      items={items}
      bottom="真实响应快照，非实时推理"
    />
  );
}

function FactBoardView() {
  const items: Item[] = [
    ...confirmedBoard.parties.map((p) => ({
      title: p.name,
      chip: `当事人 ${p.party_id}`,
      description: p.role || "主体关系待核实",
      meta: p.source_text,
      tone: "muted" as const,
    })),
    ...confirmedBoard.timeline.map((e) => ({
      title: e.event_text,
      chip: e.status,
      description: `${e.date_label} · 来源：陈述`,
      meta: `${e.event_id} · ${e.fact_type}`,
      tone: statusTone(e.status),
    })),
    ...confirmedBoard.disputed_focus.map((f) => ({
      title: f.focus,
      chip: `焦点 ${f.focus_id}`,
      description: "争议焦点由问卷聚合产生",
      meta: `关联事件：${f.related_event_ids.join(", ") || "无"}`,
      tone: "accent" as const,
    })),
    ...confirmedBoard.evidence_matrix.map((e) => ({
      title: e.name,
      chip: e.status,
      description: `${e.evidence_type} · 证明方向：${e.direction}`,
      meta: `${e.evidence_id} · 拟证明 ${e.proves_event_ids.join(", ") || "无"}`,
      tone: statusTone(e.status),
    })),
  ];
  return (
    <SnapshotFrame
      title="事实确认"
      params={`jurisdiction=${factBoard.jurisdiction} · pending=${factBoard.counts.pending} · confirmed=${factBoard.counts.confirmed}`}
      subtitle="四分区事实板：当事人关系 / 时间线 / 争议焦点 / 证据矩阵。confirmed 只来自状态流转快照。"
      meta={factBoard._meta}
      items={items}
      bottom={`已确认节点：${transition.log.target_id} · ${transition.log.action} · 非实时推理`}
    />
  );
}

function OpinionView() {
  const items: Item[] = opinion.sections.map((section, idx) => ({
    title: section.title,
    chip: `引用 ${section.citation_ids.length}`,
    description: section.content.slice(0, 300) + (section.content.length > 300 ? "…（节选）" : ""),
    meta: `段落 ${idx + 1} / ${opinion.sections.length}`,
    tone: "accent",
  }));
  return (
    <SnapshotFrame
      title="五段式意见书"
      params={`risk=${opinion.risk_level} · citations=${opinion.citations.length}`}
      subtitle="每一条结论都挂现行法条原文；检索不到即标注证据不足，不编造。"
      lead={questionnaire.definition.ask_prompt}
      meta={opinion._meta}
      items={items}
      bottom={opinion.demo_note}
    />
  );
}

function RoutesView() {
  const items: Item[] = routes.routes.map((route) => ({
    title: route.name,
    chip: route.status,
    description: route.conditions.join(" · ") || "无前置条件",
    meta: `${route.route_id} · ${route.type} · 时效：${
      route.limitation_periods.map((p) => `${p.period_type} ${p.duration}（${p.verified ? "已核验" : "待核验"}）`).join("；") || "未提供"
    }`,
    tone: statusTone(route.status),
  }));
  return (
    <SnapshotFrame
      title="程序路径指引"
      params={`scenario_id=${routes.scenario_id} · recommended=${routes.recommended.join(",")} · blocked=${routes.blocked_prerequisites.length}`}
      subtitle="推荐只基于已确认事实；法定前置程序不得跳过。"
      meta={routes._meta}
      items={items}
      bottom={routes.blocked_prerequisites.join("；") || "无阻断前置"}
    />
  );
}

function CompleteView() {
  const items: Item[] = [
    {
      title: "状态流转留痕",
      chip: transition.log.action,
      description: transition.log.target_text,
      meta: `${transition.log.target_id} · actor=${transition.log.actor} · ${transition.log.ts}`,
      tone: "success",
    },
    {
      title: "流转依据",
      chip: "basis",
      description: transition.log.basis,
      meta: `confirmed=${confirmedBoard.counts.confirmed} · pending=${confirmedBoard.counts.pending} · to_verify=${confirmedBoard.counts.to_verify}`,
      tone: "muted",
    },
    {
      title: "待核实事项",
      chip: `${confirmedBoard.to_verify_items.length} 项`,
      description: confirmedBoard.to_verify_items.slice(0, 5).join(" · "),
      meta: "未在快照中确认的事实不作定级依据",
      tone: "warn",
    },
  ];
  return (
    <SnapshotFrame
      title="回放完成"
      params={`case=CASE 01 · jurisdiction=${confirmedBoard.jurisdiction}`}
      subtitle="五条链路均来自同一案例的真实响应快照，非实时推理。"
      meta={transition._meta}
      items={items}
      bottom="真实响应快照，非实时推理"
    />
  );
}

export default function DemoPage() {
  const [active, setActive] = useState<number | null>(null);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-[1120px] px-c-24 pt-c-32">
        <p className="font-dt-mono text-contract-caption uppercase tracking-[0.08em] text-dt-ink-muted">
          CASE 01 · 真实响应快照回放
        </p>
        <p className="mt-c-16 border-l-2 border-dt-rule pl-c-16 text-contract-caption text-dt-ink">
          {DEMO_MODE_TEXT[DEMO_MODE]}
        </p>
        <div className="mt-c-24 grid grid-cols-1 gap-c-32 md:grid-cols-[240px_1fr]">
          <aside aria-label="回放步骤">
            <p className="font-dt-mono text-contract-caption uppercase tracking-widest text-dt-ink-muted">
              ACTIVITY
            </p>
            <ol className="mt-c-16 border-t border-dt-rule">
              {STEPS.map((step, idx) => {
                const current = active === idx;
                return (
                  <li key={step}>
                    <button
                      type="button"
                      onClick={() => setActive(idx)}
                      aria-current={current ? "step" : undefined}
                      className={`dt-hover flex w-full items-center gap-c-12 border-b border-dt-rule py-c-12 text-left text-contract-body hover:bg-dt-accent/5 ${
                        current
                          ? "border-l-2 border-l-dt-accent pl-c-12 text-dt-ink"
                          : "text-dt-ink-muted"
                      }`}
                    >
                      <span className="font-dt-mono text-contract-caption">{String(idx + 1).padStart(2, "0")}</span>
                      <span>{step}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <p className="mt-c-24 text-contract-caption text-dt-ink-muted">
              <Link href={`${BASE}/`} className="dt-hover border-b border-dt-accent text-dt-ink hover:bg-dt-accent/5">
                ← 返回首页
              </Link>
            </p>
          </aside>

          <div>
            {active === null ? (
              <section className="rounded-contract-lg border border-dt-rule bg-dt-paper-raised p-c-48 text-center shadow-contract-hairline">
                <p className="text-contract-body text-dt-ink-muted">选择左侧案例载入回放</p>
                <p className="mt-c-8 font-dt-mono text-contract-caption text-dt-ink-muted">
                  不显示进度条，不模拟推理过程
                </p>
              </section>
            ) : active === 0 ? (
              <QuestionnaireView />
            ) : active === 1 ? (
              <FactBoardView />
            ) : active === 2 ? (
              <OpinionView />
            ) : active === 3 ? (
              <RoutesView />
            ) : (
              <CompleteView />
            )}
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
