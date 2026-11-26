"use client";

import { useState } from "react";
import type {
  Citation,
  LegalOpinionDocument,
  OpinionCitationItem,
  OpinionConclusion,
  OpinionResponse,
} from "@/lib/api";
import LegalDisclaimer from "@/components/LegalDisclaimer";
import { PlainAnswerSection } from "@/components/PlainAnswerCard";
import PlainToggle from "@/components/PlainToggle";

const RISK_META = {
  high: { label: "风险：高", cls: "bg-danger/15 text-danger" },
  medium: { label: "风险：中", cls: "bg-warn/15 text-warn" },
  low: { label: "风险：低", cls: "bg-ok/15 text-ok" },
};

const JUR_LABEL: Record<string, string> = {
  CN: "中国",
  JP: "日本",
  KR: "韩国",
  SG: "新加坡",
  OTHER: "其他",
};

const JUR_BADGE: Record<string, string> = {
  CN: "jur-cn",
  JP: "jur-jp",
  KR: "jur-kr",
  SG: "jur-sg",
};

/** 五段固定标题（顺序不变，缺一不可） */
const SECTION_TITLES = {
  facts: "一、事实认定",
  law: "二、法律适用",
  risk: "三、风险等级",
  actions: "四、行动建议",
  limitations: "五、限制提示",
} as const;

/**
 * 引用条目 chip：点击展开法条原文 / 法域 / 官源出处链接（可点击溯源）。
 */
function CitationChip({ item }: { item: OpinionCitationItem }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="ml-1 inline-flex flex-col align-top">
      <button
        type="button"
        className="chip border border-line font-mono text-accent-soft underline decoration-dotted"
        aria-expanded={open}
        aria-label={`引用溯源 ${item.law_title} ${item.article_no}`}
        onClick={() => setOpen((v) => !v)}
      >
        [CIT-{item.citation_id}]
      </button>
      {open && (
        <span className="mt-1 block w-full max-w-xl rounded-lg border border-line bg-surface-sunken/50 p-3 text-left">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-fg">
              《{item.law_title}》{item.article_no}
            </span>
            <span className={`chip ${JUR_BADGE[item.jurisdiction] ?? "border border-line"}`}>
              {JUR_LABEL[item.jurisdiction] ?? item.jurisdiction}
            </span>
            <span className="chip border border-line text-fg-subtle">
              时效：{item.effective_status}
            </span>
          </span>
          <p className="mt-1.5 whitespace-pre-wrap text-xs leading-6 text-fg-muted">{item.text}</p>
          {item.source_url && (
            <a
              href={item.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-block text-xs text-accent-soft underline"
            >
              官方法规源 ↗
            </a>
          )}
        </span>
      )}
    </span>
  );
}

/** 结论行：结论文本 + 逐条对应引用（可点击溯源）；无引用即「证据不足」。 */
function ConclusionRow({
  concl,
  byId,
}: {
  concl: OpinionConclusion;
  byId: Map<string, OpinionCitationItem>;
}) {
  if (concl.insufficient) {
    return (
      <li className="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-xs leading-6 text-fg-muted">
        <span className="chip mr-1 bg-warn/15 text-warn">证据不足</span>
        {concl.conclusion}
      </li>
    );
  }
  return (
    <li className="rounded-lg border border-line bg-surface-sunken/50 px-3 py-2 text-xs leading-6 text-fg-muted">
      {concl.conclusion}
      {concl.citation_ids.map((id) => {
        const item = byId.get(id);
        return item ? (
          <CitationChip key={id} item={item} />
        ) : (
          <span key={id} className="chip ml-1 border border-line font-mono text-fg-subtle">
            [CIT-{id}]
          </span>
        );
      })}
    </li>
  );
}

/** 一段分栏面板：左侧强调条 + 编号标题 + 内容。 */
function SectionPanel({
  title,
  tone = "accent",
  children,
  alwaysOpen = false,
}: {
  title: string;
  tone?: "accent" | "warn" | "ok";
  children: React.ReactNode;
  alwaysOpen?: boolean;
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
      data-always-open={alwaysOpen ? "true" : undefined}
    >
      <h3 className="text-sm font-semibold text-accent-soft">{title}</h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function FactListView({ items, cls }: { items: string[]; cls: string }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-1">
      {items.map((t, i) => (
        <li key={i} className={`text-xs leading-6 ${cls}`}>
          · {t}
        </li>
      ))}
    </ul>
  );
}

/**
 * P0-3 视图：五段式法律意见书（结构化分栏）。
 * 一、事实认定 二、法律适用 三、风险等级 四、行动建议 五、限制提示（常驻不可关闭）
 *
 * - 引用条目可点击溯源到法条原文（法条原文 / 法域 / 官源链接）
 * - 结论与引用逐条对应；无引用结论一律显示「证据不足/未检索到适用依据」
 * - 限制提示段常驻、不可关闭（不进通俗模式折叠区）
 * - 通俗模式：白话在上、五段原文收进可展开区（限制提示段除外）
 */
export default function OpinionView({ opinion }: { opinion: OpinionResponse }) {
  const doc: LegalOpinionDocument | null | undefined = opinion.document;
  const risk = RISK_META[opinion.risk_level];
  const byId = new Map<string, OpinionCitationItem>();
  for (const c of doc?.citation_items ?? []) byId.set(c.citation_id, c);
  if (!byId.size) {
    for (const c of opinion.citations as Citation[]) {
      byId.set(c.statute_id, {
        citation_id: c.statute_id,
        law_title: c.law_title,
        article_no: c.article_no,
        text: c.text,
        jurisdiction: c.jurisdiction,
        language: c.language,
        source_url: c.source_url,
        effective_status: c.effective_status,
      });
    }
  }

  // ---- 结构化五段（document 存在时）----
  const structuredBody = doc ? (
    <div className="space-y-3">
      {/* 一、事实认定 */}
      <SectionPanel title={SECTION_TITLES.facts}>
        <div className="space-y-2.5">
          {doc.facts.parties.length > 0 && (
            <div>
              <p className="text-xs font-medium text-fg">当事人</p>
              <p className="mt-1 flex flex-wrap gap-1.5">
                {doc.facts.parties.map((p) => (
                  <span key={p} className="chip border border-line text-fg-muted">
                    {p}
                  </span>
                ))}
              </p>
            </div>
          )}
          {doc.facts.disputed_focus.length > 0 && (
            <div>
              <p className="text-xs font-medium text-fg">争议焦点</p>
              <FactListView items={doc.facts.disputed_focus} cls="text-fg-muted" />
            </div>
          )}
          {doc.facts.evidence_materials.length > 0 && (
            <div>
              <p className="text-xs font-medium text-fg">证据材料</p>
              <p className="mt-1 flex flex-wrap gap-1.5">
                {doc.facts.evidence_materials.map((e) => (
                  <span key={e} className="chip border border-line text-fg-muted">
                    {e}
                  </span>
                ))}
              </p>
            </div>
          )}
          {doc.facts.timeline.length > 0 && (
            <div>
              <p className="text-xs font-medium text-fg">时间线</p>
              <ul className="mt-1 space-y-1">
                {doc.facts.timeline.map((t, i) => (
                  <li key={i} className="text-xs leading-6 text-fg-muted">
                    <span className="mr-1 font-mono text-fg-subtle">{t.date_label}</span>
                    {t.event_text}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <p className="text-xs font-medium text-ok">已确认事实</p>
            {doc.facts.confirmed_facts.length ? (
              <FactListView items={doc.facts.confirmed_facts} cls="text-fg-muted" />
            ) : (
              <p className="text-xs text-fg-subtle">（无已确认事实，全部结论均需先固定证据）</p>
            )}
          </div>
          <div>
            <p className="text-xs font-medium text-warn">假设或待核实事实（显式标注，不作确定性判断依据）</p>
            {doc.facts.pending_facts.length ? (
              <FactListView items={doc.facts.pending_facts} cls="text-fg-muted" />
            ) : (
              <p className="text-xs text-fg-subtle">（无）</p>
            )}
          </div>
          {doc.facts.to_verify_items.length > 0 && (
            <div>
              <p className="text-xs font-medium text-warn">待核实事项</p>
              <FactListView items={doc.facts.to_verify_items} cls="text-fg-muted" />
            </div>
          )}
        </div>
      </SectionPanel>

      {/* 二、法律适用 */}
      <SectionPanel title={SECTION_TITLES.law}>
        <div className="space-y-3">
          {doc.law.groups.map((g) => (
            <div key={g.jurisdiction}>
              <p className="flex items-center gap-1.5 text-xs font-medium text-fg">
                <span className={`chip ${JUR_BADGE[g.jurisdiction] ?? "border border-line"}`}>
                  {g.label}
                </span>
                法域适用
              </p>
              <ul className="mt-1.5 space-y-1.5">
                {g.conclusions.map((c, i) => (
                  <ConclusionRow key={i} concl={c} byId={byId} />
                ))}
              </ul>
            </div>
          ))}
          {!doc.law.groups.length && (
            <p className="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-fg-muted">
              证据不足/未检索到适用依据：本次检索未命中与案情直接对应的现行有效法条，不给出法律适用结论。
            </p>
          )}
          {doc.law.insufficient_notes.map((n, i) => (
            <p key={i} className="text-xs leading-6 text-fg-subtle">
              · {n}
            </p>
          ))}
        </div>
      </SectionPanel>

      {/* 三、风险等级 */}
      <SectionPanel title={SECTION_TITLES.risk} tone="warn">
        <div className="space-y-2">
          <p className="flex flex-wrap items-center gap-2">
            <span className={`chip ${risk.cls}`}>
              风险等级：{doc.risk.level_label}
            </span>
            <span className="text-xs text-fg-subtle">（只基于已确认事实与检索依据判断，不构成必胜结论）</span>
          </p>
          <FactListView items={doc.risk.reasons} cls="text-fg-muted" />
          {(doc.risk.basis_facts.length > 0 || doc.risk.basis_citations.length > 0) && (
            <p className="text-xs text-fg-subtle">
              定级依据：已确认事实 {doc.risk.basis_facts.length} 条 · 检索法条{" "}
              {doc.risk.basis_citations.length} 条
            </p>
          )}
        </div>
      </SectionPanel>

      {/* 四、行动建议 */}
      <SectionPanel title={SECTION_TITLES.actions} tone="ok">
        <div className="space-y-3">
          <div>
            <p className="text-xs font-medium text-fg">步骤</p>
            <ol className="mt-1 space-y-1">
              {doc.actions.steps.map((s, i) => (
                <li key={i} className="text-xs leading-6 text-fg-muted">
                  {i + 1}. {s}
                </li>
              ))}
            </ol>
          </div>
          <div>
            <p className="text-xs font-medium text-fg">争议解决路径与时效</p>
            <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {doc.actions.paths.map((p) => (
                <div key={p.path} className="rounded-lg border border-line bg-surface-sunken/50 p-2.5">
                  <p className="text-xs font-semibold text-accent-soft">{p.path}</p>
                  <ul className="mt-1 space-y-0.5">
                    {p.steps.map((s, i) => (
                      <li key={i} className="text-xs leading-5 text-fg-muted">
                        · {s}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 text-xs leading-5 text-warn">时效提示：{p.limitation_note}</p>
                </div>
              ))}
            </div>
          </div>
          <p className="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-xs leading-6 text-fg-muted">
            资质边界：{doc.actions.restriction}
          </p>
        </div>
      </SectionPanel>
    </div>
  ) : null;

  // ---- 限制提示（常驻不可关闭，不进折叠区）----
  const limitations = doc?.limitations;
  const limitationPanel = (
    <SectionPanel title={SECTION_TITLES.limitations} tone="warn" alwaysOpen>
      <div className="space-y-2">
        <p className="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-xs leading-6 text-fg-muted">
          {limitations?.disclaimer ?? opinion.disclaimers?.[0] ?? ""}
        </p>
        {limitations?.assumptions && limitations.assumptions.length > 0 && (
          <div>
            <p className="text-xs font-medium text-fg">本次用到的假设</p>
            <FactListView items={limitations.assumptions} cls="text-fg-muted" />
          </div>
        )}
        {(limitations?.to_verify_items ?? opinion.to_verify_items ?? []).length > 0 && (
          <div>
            <p className="text-xs font-medium text-fg">未核实事项</p>
            <FactListView
              items={limitations?.to_verify_items ?? opinion.to_verify_items ?? []}
              cls="text-fg-muted"
            />
          </div>
        )}
        {limitations?.info_boundaries && limitations.info_boundaries.length > 0 && (
          <div>
            <p className="text-xs font-medium text-fg">信息边界</p>
            <FactListView items={limitations.info_boundaries} cls="text-fg-subtle" />
          </div>
        )}
      </div>
    </SectionPanel>
  );

  // ---- 通俗模式兼容：五段原文（限制提示除外）进可展开区 ----
  const legacySections = opinion.sections.filter((s) => !s.title.includes("限制提示"));
  const legacy = (
    <div className="space-y-5">
      {opinion.risk_reasons.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-line bg-surface-sunken/50 p-3">
          {opinion.risk_reasons.map((r, i) => (
            <li key={i} className="text-xs leading-5 text-fg-muted">
              · {r}
            </li>
          ))}
        </ul>
      )}
      {legacySections.map((s, i) => (
        <div key={i}>
          <h3 className="text-sm font-semibold text-accent-soft">{s.title}</h3>
          <article className="mt-1.5 whitespace-pre-wrap text-sm leading-7 text-fg-muted">
            {s.content}
          </article>
          {s.citation_ids.length > 0 && (
            <p className="mt-1.5 text-xs text-fg-subtle">
              本段引用：
              {s.citation_ids.map((id) => {
                const item = byId.get(id);
                return item ? (
                  <CitationChip key={id} item={item} />
                ) : (
                  <span key={id} className="chip ml-1 border border-line font-mono text-fg-subtle">
                    {id}
                  </span>
                );
              })}
            </p>
          )}
        </div>
      ))}
    </div>
  );

  const professional = structuredBody ?? legacy;

  const opinionText =
    opinion.sections
      .filter((s) => s.title.includes("法律适用") || s.title.includes("风险"))
      .map((s) => s.content)
      .join("\n\n") ||
    opinion.sections.map((s) => s.content).join("\n\n");

  return (
    <section className="card p-5" aria-label="法律意见书">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold text-fg">法律意见书（五段式）</h2>
        <span className={`chip ${risk.cls}`}>{risk.label}</span>
        <span className="chip bg-accent/15 text-accent-soft">
          {opinion.generation_mode === "server_llm" || opinion.mode === "server"
            ? "LLM 生成"
            : "模板组装（无 LLM）"}
        </span>
        <span className="chip border border-line text-fg-muted">AI 生成</span>
        {(opinion.generation_mode ?? "demo_template") === "demo_template" && (
          <span className="chip bg-warn/15 text-warn">演示生成</span>
        )}
        <span
          className={`chip ${
            opinion.nli.status === "degraded"
              ? "bg-danger/15 text-danger"
              : opinion.nli.status === "pass"
                ? "bg-ok/15 text-ok"
                : "bg-warn/15 text-warn"
          }`}
        >
          NLI：{opinion.nli.status === "pass" ? "一致" : opinion.nli.status === "degraded" ? "支撑不足·降级" : "未验证"}
        </span>
        <PlainToggle className="ml-auto" />
      </div>

      {opinion.demo_note && (
        <p className="mb-3 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-xs leading-5 text-fg-muted">
          {opinion.demo_note}
        </p>
      )}

      {/* 五段正文（一~四）：通俗模式下白话在上、原文收进可展开区 */}
      <PlainAnswerSection
        input={{
          kind: "opinion",
          text: opinionText,
          citations: opinion.citations,
          nli: opinion.nli,
          riskLevel: opinion.risk_level,
          riskNotes: opinion.risk_reasons,
        }}
        sourceLabel="五段式意见书原文（事实认定 / 法律适用 / 风险等级 / 行动建议）"
        professional={professional}
        source={professional}
      />

      {/* 五、限制提示：常驻、不可关闭 */}
      <div className="mt-4">{limitationPanel}</div>

      <LegalDisclaimer className="mt-4" />
    </section>
  );
}
