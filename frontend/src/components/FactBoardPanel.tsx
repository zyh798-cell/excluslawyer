"use client";

import { useState } from "react";
import type {
  EvidenceEntry,
  FactBoard,
  FactBoardEvent,
  FactStatus,
  FactType,
  FocusNode,
  PartyNode,
} from "@/lib/api";
import LegalDisclaimer from "@/components/LegalDisclaimer";
import { SkeletonCard } from "@/components/Skeleton";

/** 事实状态令牌（语义令牌，对齐 FactPanel 配色口径）：绿=已确认 黄=待确认/待核实 */
const STATUS_META: Record<FactStatus, { label: string; cls: string; dot: string }> = {
  confirmed: { label: "已确认", cls: "bg-ok/15 text-dt-ink", dot: "bg-ok" },
  pending: { label: "待确认", cls: "bg-warn/15 text-dt-ink", dot: "bg-warn" },
  to_verify: { label: "待核实", cls: "bg-warn/15 text-dt-ink", dot: "bg-warn" },
};

/** 原四分类语义徽章（沿用 FactPanel 令牌：假设紫 / 主张蓝） */
const TYPE_BADGE: Partial<Record<FactType, { label: string; cls: string }>> = {
  assumption: { label: "假设", cls: "bg-dt-accent/15 text-dt-ink" },
  claim: { label: "主张", cls: "bg-accent/15 text-accent-soft" },
};

const SOURCE_CLS: Record<string, string> = {
  陈述: "border border-line text-fg-subtle",
  证据: "bg-accent/15 text-accent-soft",
  待核实: "bg-warn/15 text-dt-ink",
};

const EV_STATUS_CLS: Record<string, string> = {
  已提交: "bg-ok/15 text-dt-ink",
  待补充: "bg-warn/15 text-dt-ink",
  待核实: "bg-warn/15 text-dt-ink",
};

/** 四分区小节面板（对齐 OpinionView SectionPanel 视觉：左强调条 + 编号标题） */
function BoardSection({
  title,
  tone = "accent",
  children,
}: {
  title: string;
  tone?: "accent" | "warn" | "ok";
  children: React.ReactNode;
}) {
  const bar =
    tone === "warn"
      ? "border-l-warn"
      : tone === "ok"
        ? "border-l-ok"
        : "border-l-accent";
  return (
    <section
      className={`rounded-lg border border-line border-l-4 ${bar} bg-surface-raised/40 p-3.5`}
      aria-label={title}
    >
      <h3 className="text-sm font-semibold text-accent-soft">{title}</h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}

/** 事件行操作：确认（展开依据输入，留痕）/ 撤回确认 */
function EventActions({
  event,
  pending,
  onTransition,
}: {
  event: FactBoardEvent;
  pending: string;
  onTransition: (targetId: string, action: "confirm" | "retract", basis: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [basis, setBasis] = useState("基于当事人陈述");

  if (event.status === "confirmed") {
    return (
      <button
        type="button"
        className="btn btn-ghost !px-2 !py-0.5 text-[11px]"
        onClick={() => onTransition(event.event_id, "retract", "")}
        disabled={pending !== ""}
        aria-label={`撤回确认 ${event.event_id}`}
        title="撤回后该事实退回待确认，操作留痕"
      >
        撤回确认
      </button>
    );
  }
  if (!editing) {
    return (
      <button
        type="button"
        className="btn btn-ghost !px-2 !py-0.5 text-[11px]"
        onClick={() => setEditing(true)}
        disabled={pending !== ""}
        aria-label={`确认事实 ${event.event_id}`}
        title="确认后该事实才能作为意见书依据，需填写依据留痕"
      >
        确认
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <input
        value={basis}
        onChange={(e) => setBasis(e.target.value)}
        aria-label={`确认依据 ${event.event_id}`}
        placeholder="基于哪条陈述或证据（必填）"
        className="w-44 rounded-md border border-line bg-surface-sunken px-2 py-1 text-[11px] text-fg"
      />
      <button
        type="button"
        className="btn btn-primary !px-2 !py-0.5 text-[11px]"
        onClick={() => {
          onTransition(event.event_id, "confirm", basis);
          setEditing(false);
        }}
        disabled={pending !== "" || !basis.trim()}
        aria-label={`确认提交 ${event.event_id}`}
      >
        确认提交
      </button>
      <button
        type="button"
        className="btn btn-ghost !px-2 !py-0.5 text-[11px]"
        onClick={() => setEditing(false)}
        aria-label={`取消确认 ${event.event_id}`}
      >
        取消
      </button>
    </span>
  );
}

/** 时间线事件行 */
function EventRow({
  event,
  pending,
  onTransition,
}: {
  event: FactBoardEvent;
  pending: string;
  onTransition: (targetId: string, action: "confirm" | "retract", basis: string) => void;
}) {
  const meta = STATUS_META[event.status];
  const typeBadge = TYPE_BADGE[event.fact_type];
  return (
    <li className="relative pb-4 last:pb-0">
      <span
        className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface-base ${meta.dot}`}
      />
      <p className="flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
        <span className="font-mono">{event.date_label}</span>
        {!event.time_known && (
          <span className="chip bg-warn/15 text-dt-ink">时间不明</span>
        )}
        <span className={`chip ${SOURCE_CLS[event.source] ?? "border border-line"}`}>
          来源：{event.source}
        </span>
        <span className={`chip ${meta.cls}`}>{meta.label}</span>
        {typeBadge && <span className={`chip ${typeBadge.cls}`}>{typeBadge.label}</span>}
        <span className="chip border border-line font-mono text-fg-subtle">{event.event_id}</span>
      </p>
      <p className="mt-0.5 text-sm leading-6 text-fg-muted">{event.event_text}</p>
      <div className="mt-1">
        <EventActions event={event} pending={pending} onTransition={onTransition} />
      </div>
    </li>
  );
}

/** 当事人卡：称谓 + 角色 + 关系 + 关联标注（出处原文） */
function PartyCard({ party }: { party: PartyNode }) {
  return (
    <div className="rounded-lg border border-line bg-surface-sunken/50 p-2.5">
      <p className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-semibold text-fg">{party.name}</span>
        {party.role && (
          <span className="chip bg-accent/15 text-accent-soft">{party.role}</span>
        )}
        <span className="chip border border-line font-mono text-fg-subtle">{party.party_id}</span>
      </p>
      {party.relation && (
        <p className="mt-1 text-xs leading-5 text-fg-muted">关系：{party.relation}</p>
      )}
      {party.source_text && (
        <p className="mt-1 text-[11px] leading-5 text-fg-subtle">出处：{party.source_text}</p>
      )}
    </div>
  );
}

/** 争议焦点卡：原文焦点 + 关联事实/证据可点击展开溯源 */
function FocusCard({
  node,
  eventsById,
  evidenceById,
}: {
  node: FocusNode;
  eventsById: Map<string, FactBoardEvent>;
  evidenceById: Map<string, EvidenceEntry>;
}) {
  const [open, setOpen] = useState(false);
  const total = node.related_event_ids.length + node.related_evidence_ids.length;
  return (
    <li className="rounded-lg border border-line bg-surface-sunken/50 px-3 py-2.5">
      <p className="flex flex-wrap items-center gap-1.5 text-xs leading-6 text-fg-muted">
        <span className="chip border border-line font-mono text-fg-subtle">{node.focus_id}</span>
        {node.focus}
        <button
          type="button"
          className="chip border border-line font-mono text-accent-soft underline decoration-dotted"
          aria-expanded={open}
          aria-label={`焦点溯源 ${node.focus_id}`}
          onClick={() => setOpen((v) => !v)}
        >
          溯源 {total} 项
        </button>
      </p>
      {open && (
        <div className="mt-2 space-y-1.5">
          {node.related_event_ids.map((id) => {
            const ev = eventsById.get(id);
            return ev ? (
              <p key={id} className="text-xs leading-5 text-fg-muted">
                <span className={`chip mr-1 ${STATUS_META[ev.status].cls}`}>
                  {STATUS_META[ev.status].label}
                </span>
                <span className="font-mono mr-1 text-fg-subtle">{id}</span>
                {ev.event_text}
              </p>
            ) : null;
          })}
          {node.related_evidence_ids.map((id) => {
            const ev = evidenceById.get(id);
            return ev ? (
              <p key={id} className="text-xs leading-5 text-fg-muted">
                <span className={`chip mr-1 ${EV_STATUS_CLS[ev.status] ?? ""}`}>{ev.status}</span>
                <span className="font-mono mr-1 text-fg-subtle">{id}</span>
                证据「{ev.name}」（{ev.evidence_type}）
              </p>
            ) : null;
          })}
          {total === 0 && (
            <p className="text-xs text-fg-subtle">（暂无直接关联的事实节点或证据，待补充）</p>
          )}
        </div>
      )}
    </li>
  );
}

/** 证据矩阵行（CitationChip 式交互：点击展开证明的事实与备注） */
function EvidenceRow({
  entry,
  eventsById,
}: {
  entry: EvidenceEntry;
  eventsById: Map<string, FactBoardEvent>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-lg border border-line bg-surface-sunken/50 px-3 py-2.5">
      <p className="flex flex-wrap items-center gap-1.5 text-xs leading-6 text-fg-muted">
        <button
          type="button"
          className="chip border border-line font-mono text-accent-soft underline decoration-dotted"
          aria-expanded={open}
          aria-label={`证据详情 ${entry.evidence_id}`}
          onClick={() => setOpen((v) => !v)}
        >
          {entry.name}
        </button>
        <span className="chip border border-line text-fg-subtle">{entry.evidence_type}</span>
        <span className={`chip ${EV_STATUS_CLS[entry.status] ?? ""}`}>{entry.status}</span>
        <span className="chip border border-line text-fg-subtle">方向：{entry.direction}</span>
        <span className="chip border border-line font-mono text-fg-subtle">{entry.evidence_id}</span>
      </p>
      {open && (
        <div className="mt-2 space-y-1.5">
          {entry.proves_event_ids.length > 0 ? (
            entry.proves_event_ids.map((id) => {
              const ev = eventsById.get(id);
              return ev ? (
                <p key={id} className="text-xs leading-5 text-fg-muted">
                  <span className="font-mono mr-1 text-fg-subtle">{id}</span>
                  证明事实：{ev.event_text}
                </p>
              ) : null;
            })
          ) : (
            <p className="text-xs text-fg-subtle">（尚未绑定事实节点，可通过证据关联接口绑定）</p>
          )}
          {entry.notes && <p className="text-xs leading-5 text-fg-subtle">备注：{entry.notes}</p>}
        </div>
      )}
    </li>
  );
}

/**
 * P2-13 视图：案件事实板（四分区：当事人关系 / 时间线 / 争议焦点 / 证据矩阵）。
 *
 * - 待确认（pending）/已确认（confirmed）语义令牌区分；待核实显式标注
 * - 单条确认（必填依据留痕）/ 撤回操作；只有 confirmed 才能作为意见书依据
 * - 争议焦点与证据条目可点击展开溯源（CitationChip 式交互）
 * - 限制提示常驻不可关闭（全站固定免责口径）+ AI 生成标注
 */
export default function FactBoardPanel({
  board,
  loading = false,
  error = "",
  hasInput = false,
  onGenerate,
  onRetry,
  onTransition,
}: {
  board: FactBoard | null;
  loading?: boolean;
  error?: string;
  hasInput?: boolean;
  onGenerate?: () => void;
  onRetry?: () => void;
  onTransition?: (targetId: string, action: "confirm" | "retract", basis: string) => void;
}) {
  const [pendingId, setPendingId] = useState("");

  if (loading) {
    return (
      <div aria-busy="true" aria-live="polite" data-testid="factboard-loading">
        <span className="sr-only">案件事实板生成中</span>
        <SkeletonCard lines={5} />
      </div>
    );
  }

  if (error) {
    return (
      <section className="card p-5" aria-label="案件事实板" data-testid="factboard-error">
        <h2 className="text-base font-semibold text-fg">案件事实板（四分区）</h2>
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

  if (!board) {
    return (
      <section className="card p-5" aria-label="案件事实板" data-testid="factboard-empty">
        <h2 className="text-base font-semibold text-fg">案件事实板（四分区）</h2>
        <p className="mt-2 text-sm leading-6 text-fg-muted">
          尚未构建事实板。点击下方按钮，按固定四分区输出：
          <span className="text-accent-soft">当事人关系 / 时间线 / 争议焦点 / 证据矩阵</span>
          ，并支持逐条确认事实状态（留痕）。
        </p>
        {onGenerate && (
          <button
            type="button"
            className="btn btn-primary mt-3"
            onClick={onGenerate}
            disabled={!hasInput}
            aria-label="生成意见书并构建事实板"
          >
            生成意见书并构建事实板
          </button>
        )}
        {!hasInput && (
          <p className="mt-2 text-xs text-fg-subtle">请先在上方填写案情描述或选择场景问卷。</p>
        )}
      </section>
    );
  }

  const eventsById = new Map(board.timeline.map((e) => [e.event_id, e]));
  const evidenceById = new Map(board.evidence_matrix.map((e) => [e.evidence_id, e]));

  async function handleTransition(
    targetId: string,
    action: "confirm" | "retract",
    basis: string
  ) {
    if (!onTransition) return;
    setPendingId(`${action}:${targetId}`);
    try {
      await onTransition(targetId, action, basis);
    } finally {
      setPendingId("");
    }
  }

  return (
    <div data-testid="factboard-result">
      <section className="card p-5" aria-label="案件事实板">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold text-fg">案件事实板（四分区）</h2>
          <span className="chip bg-ok/15 text-dt-ink">已确认 × {board.counts.confirmed ?? 0}</span>
          <span className="chip bg-warn/15 text-dt-ink">待确认 × {board.counts.pending ?? 0}</span>
          <span className="chip bg-warn/15 text-dt-ink">待核实 × {board.counts.to_verify ?? 0}</span>
          <span className="chip border border-line text-fg-muted">AI 生成</span>
          <span className="chip bg-warn/15 text-dt-ink">演示抽取</span>
        </div>

        {board.demo_note && (
          <p className="mb-3 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-xs leading-5 text-fg-muted">
            {board.demo_note}
          </p>
        )}

        <div className="space-y-3">
          {/* 一、当事人与关系 */}
          <BoardSection title="一、当事人与关系">
            {board.parties.length > 0 ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {board.parties.map((p) => (
                  <PartyCard key={p.party_id} party={p} />
                ))}
              </div>
            ) : (
              <p className="text-xs text-fg-subtle">（案情未提及当事人，待补充）</p>
            )}
          </BoardSection>

          {/* 二、时间线 */}
          <BoardSection title="二、时间线">
            <ol className="space-y-0 border-l border-line pl-4">
              {board.timeline.map((e) => (
                <EventRow
                  key={e.event_id}
                  event={e}
                  pending={pendingId}
                  onTransition={handleTransition}
                />
              ))}
            </ol>
          </BoardSection>

          {/* 三、争议焦点 */}
          <BoardSection title="三、争议焦点">
            {board.disputed_focus.length > 0 ? (
              <ul className="space-y-1.5">
                {board.disputed_focus.map((f) => (
                  <FocusCard
                    key={f.focus_id}
                    node={f}
                    eventsById={eventsById}
                    evidenceById={evidenceById}
                  />
                ))}
              </ul>
            ) : (
              <p className="text-xs text-fg-subtle">（争议焦点待归纳，请补充具体诉求）</p>
            )}
          </BoardSection>

          {/* 四、证据矩阵 */}
          <BoardSection title="四、证据矩阵">
            {board.evidence_matrix.length > 0 ? (
              <ul className="space-y-1.5">
                {board.evidence_matrix.map((e) => (
                  <EvidenceRow key={e.evidence_id} entry={e} eventsById={eventsById} />
                ))}
              </ul>
            ) : (
              <p className="text-xs text-fg-subtle">（案情未提及证据材料，待补充）</p>
            )}
          </BoardSection>

          {/* 待核实事项（缺项归集，不脑补） */}
          {board.to_verify_items.length > 0 && (
            <BoardSection title="待核实事项（事实缺项）" tone="warn">
              <ul className="space-y-1">
                {board.to_verify_items.map((t, i) => (
                  <li key={i} className="text-xs leading-6 text-fg-muted">
                    · {t}
                  </li>
                ))}
              </ul>
            </BoardSection>
          )}

          {/* 操作记录（状态流转留痕） */}
          {board.logs.length > 0 && (
            <BoardSection title="操作记录（状态流转留痕）" tone="ok">
              <ul className="space-y-1.5">
                {board.logs.map((l, i) => (
                  <li key={i} className="text-xs leading-5 text-fg-muted">
                    <span className="font-mono mr-1 text-fg-subtle">{l.ts}</span>
                    {l.actor === "user" ? "用户" : l.actor}
                    {l.action === "confirm" ? " 确认 " : " 撤回 "}
                    <span className="font-mono mr-1">{l.target_id}</span>
                    {l.basis && <span className="text-fg-subtle">依据：{l.basis}</span>}
                  </li>
                ))}
              </ul>
            </BoardSection>
          )}
        </div>

        {/* 限制提示：常驻、不可关闭（全站固定免责口径） */}
        <div className="mt-4">
          <LegalDisclaimer />
        </div>
      </section>
    </div>
  );
}
