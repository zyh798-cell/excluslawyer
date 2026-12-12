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

/** 风险三档：保留 danger / warn / ok 语义方向；视觉=4px 圆角小标签 + 左侧 2px 状态色竖条（禁大胶囊/大色块）。
    文字统一 text-dt-ink（亮纸底 danger 4.53 勉强合规、warn 3.38 / ok 3.90 不达 AA），
    状态语义只由 border 竖条与 bg 低透明底承载。 */
const RISK_META = {
  high: { label: "风险：高", cls: "border-danger bg-danger/10 text-dt-ink" },
  medium: { label: "风险：中", cls: "border-warn bg-warn/10 text-dt-ink" },
  low: { label: "风险：低", cls: "border-ok bg-ok/10 text-dt-ink" },
} as const;

/** 风险小标签基类：4px 圆角 + 左侧 2px 竖条（竖条色由 RISK_META.cls 的 border-* 提供）。 */
const RISK_LABEL =
  "inline-flex items-center rounded-contract-xs border-l-2 py-1 pl-c-12 pr-c-12 text-contract-caption font-medium";

const JUR_LABEL: Record<string, string> = {
  CN: "中国",
  JP: "日本",
  KR: "韩国",
  SG: "新加坡",
  OTHER: "其他",
};

/** 法域标签：4px 圆角 + 1px dt-rule 边框 + caption + ink-muted，无填充色。 */
const JUR_CHIP =
  "rounded-contract-xs border border-dt-rule px-c-8 py-0.5 text-contract-caption text-dt-ink-muted";

/** 五段固定标题（顺序不变，缺一不可）。 */
const SECTION_TITLES = {
  facts: "一、事实认定",
  law: "二、法律适用",
  risk: "三、风险等级",
  actions: "四、行动建议",
  limitations: "五、限制提示",
} as const;

/** 五段拉丁序号（editorial 视觉编号，与中文标题并置，不改动标题文案）。 */
const SECTION_NUMS = {
  facts: "01",
  law: "02",
  risk: "03",
  actions: "04",
  limitations: "05",
} as const;

/**
 * 引用条目 chip：点击展开法条原文 / 法域 / 官源出处链接（可点击溯源）。
 * 视觉：法条引用块=2px accent 左竖线 + c-16 内边距；条文号 accent+mono；原文 mono-quote+ink。
 */
function CitationChip({ item }: { item: OpinionCitationItem }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="ml-c-8 inline-flex flex-col align-top">
      <button
        type="button"
        className="rounded-contract-xs border-l-2 border-dt-accent px-c-8 py-0.5 font-dt-mono text-contract-caption text-dt-ink underline decoration-dotted underline-offset-2"
        aria-expanded={open}
        aria-label={`引用溯源 ${item.law_title} ${item.article_no}`}
        onClick={() => setOpen((v) => !v)}
      >
        [CIT-{item.citation_id}]
      </button>
      {open && (
        <span className="mt-c-8 block w-full max-w-xl rounded-contract-md border-l-2 border-dt-accent bg-dt-paper-raised py-c-8 pl-c-16 pr-c-12 text-left">
          <span className="flex flex-wrap items-center gap-c-8">
            <span className="font-dt-mono text-contract-caption text-dt-ink">
              《{item.law_title}》{item.article_no}
            </span>
            <span className={JUR_CHIP}>
              {JUR_LABEL[item.jurisdiction] ?? item.jurisdiction}
            </span>
            <span className="rounded-contract-xs border border-dt-rule px-c-8 py-0.5 text-contract-caption text-dt-ink-muted">
              时效：{item.effective_status}
            </span>
          </span>
          <p className="mt-c-8 whitespace-pre-wrap font-dt-mono text-contract-mono-quote text-dt-ink">
            {item.text}
          </p>
          {item.source_url && (
            <a
              href={item.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-c-8 inline-block text-contract-caption text-dt-interactive underline underline-offset-2"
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
      <li className="rounded-contract-md border-l-2 border-warn bg-warn/10 py-c-8 pl-c-16 pr-c-12 text-contract-body font-dt-sans text-dt-ink-muted">
        <span className="mr-c-8 inline-block rounded-contract-xs px-c-8 py-0.5 text-contract-caption font-medium text-dt-ink">
          证据不足
        </span>
        {concl.conclusion}
      </li>
    );
  }
  return (
    <li className="rounded-contract-md border-l-2 border-dt-rule bg-dt-paper-raised py-c-8 pl-c-16 pr-c-12 text-contract-body font-dt-sans text-dt-ink">
      {concl.conclusion}
      {concl.citation_ids.map((id) => {
        const item = byId.get(id);
        return item ? (
          <CitationChip key={id} item={item} />
        ) : (
          <span
            key={id}
            className="ml-c-8 inline-block rounded-contract-xs border border-dt-rule px-c-8 py-0.5 font-dt-mono text-contract-caption text-dt-ink-muted"
          >
            [CIT-{id}]
          </span>
        );
      })}
    </li>
  );
}

/**
 * 一段分栏：拉丁序号（accent+mono+caption 大写）+ 标题（h2+serif+ink）+ 正文（body+sans+ink）。
 * 段间以 1px dt-rule 分隔、去掉卡片框；段五（限制提示）可置 muted 以体现次要但不可忽略。
 */
function SectionPanel({
  num,
  title,
  divider = false,
  muted = false,
  children,
  alwaysOpen = false,
}: {
  num: string;
  title: string;
  divider?: boolean;
  muted?: boolean;
  children: React.ReactNode;
  alwaysOpen?: boolean;
}) {
  const head = muted ? "text-dt-ink-muted" : "text-dt-ink";
  const body = muted ? "text-dt-ink-muted" : "text-dt-ink";
  return (
    <section
      className={
        divider
          ? "border-t border-dt-rule pb-c-16 pt-c-16"
          : "pb-c-16"
      }
      aria-label={title}
      data-always-open={alwaysOpen ? "true" : undefined}
    >
      <div className="flex items-baseline gap-c-12">
        <span aria-hidden className="font-dt-mono text-contract-caption text-dt-accent uppercase">
          {num}
        </span>
        <h3 className={`text-contract-h2 font-dt-serif ${head}`}>{title}</h3>
      </div>
      <div className={`mt-c-8 font-dt-sans ${body}`}>{children}</div>
    </section>
  );
}

function FactListView({ items, cls }: { items: string[]; cls: string }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-c-4">
      {items.map((t, i) => (
        <li key={i} className={`text-contract-body font-dt-sans ${cls}`}>
          · {t}
        </li>
      ))}
    </ul>
  );
}

/** 组标签（当事人/争议焦点/证据材料/时间线 等小标题）。 */
function SubHead({
  children,
  tone = "ink",
}: {
  children: React.ReactNode;
  tone?: "ink" | "success" | "warn";
}) {
  // 文字统一墨色：dt-success / dt-warn 在亮纸底仅 4.23:1 / 2.75:1，不达 AA；
  // tone 语义改由调用处的左侧状态竖条承载（见各调用点 border-l-2）。
  const cls = "text-dt-ink";
  return <p className={`text-contract-caption font-dt-sans ${cls}`}>{children}</p>;
}

/**
 * P0-3 视图：五段式法律意见书（editorial 纸感 · 结构化分栏）。
 * 一、事实认定 二、法律适用 三、风险等级 四、行动建议 五、限制提示（常驻不可关闭）
 *
 * - 引用条目可点击溯源到法条原文（法条原文 / 法域 / 官源链接）
 * - 结论与引用逐条对应；无引用结论一律显示「证据不足/未检索到适用依据」
 * - 限制提示段常驻、不可关闭（不进通俗模式折叠区）
 * - 通俗模式：白话在上、五段原文收进可展开区（限制提示段除外）
 *
 * 注：本页根 <section> 为透明内容区，纸感容器（dt-paper 底 / 860px 居中 / hairline+rule）
 * 由外层 OpinionPanel 三态容器统一承载，使意见书与下方 FactPanel 同处一张纸面。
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
    <div>
      {/* 一、事实认定 */}
      <SectionPanel num={SECTION_NUMS.facts} title={SECTION_TITLES.facts}>
        <div className="space-y-c-16">
          {doc.facts.parties.length > 0 && (
            <div>
              <SubHead>当事人</SubHead>
              <p className="mt-c-4 flex flex-wrap gap-c-8">
                {doc.facts.parties.map((p) => (
                  <span
                    key={p}
                    className="rounded-contract-xs border border-dt-rule px-c-8 py-0.5 text-contract-caption text-dt-ink-muted"
                  >
                    {p}
                  </span>
                ))}
              </p>
            </div>
          )}
          {doc.facts.disputed_focus.length > 0 && (
            <div>
              <SubHead>争议焦点</SubHead>
              <div className="mt-c-4">
                <FactListView items={doc.facts.disputed_focus} cls="text-dt-ink" />
              </div>
            </div>
          )}
          {doc.facts.evidence_materials.length > 0 && (
            <div>
              <SubHead>证据材料</SubHead>
              <p className="mt-c-4 flex flex-wrap gap-c-8">
                {doc.facts.evidence_materials.map((e) => (
                  <span
                    key={e}
                    className="rounded-contract-xs border border-dt-rule px-c-8 py-0.5 text-contract-caption text-dt-ink-muted"
                  >
                    {e}
                  </span>
                ))}
              </p>
            </div>
          )}
          {doc.facts.timeline.length > 0 && (
            <div>
              <SubHead>时间线</SubHead>
              <ul className="mt-c-4 space-y-c-4">
                {doc.facts.timeline.map((t, i) => (
                  <li key={i} className="text-contract-body font-dt-sans text-dt-ink">
                    <span className="mr-c-8 font-dt-mono text-contract-caption text-dt-ink-muted">
                      {t.date_label}
                    </span>
                    {t.event_text}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <SubHead tone="success">已确认事实</SubHead>
            {doc.facts.confirmed_facts.length ? (
              <div className="mt-c-4">
                <FactListView items={doc.facts.confirmed_facts} cls="text-dt-ink" />
              </div>
            ) : (
              <p className="mt-c-4 text-contract-body font-dt-sans text-dt-ink-muted">
                （无已确认事实，全部结论均需先固定证据）
              </p>
            )}
          </div>
          <div>
            <SubHead tone="warn">假设或待核实事实（显式标注，不作确定性判断依据）</SubHead>
            {doc.facts.pending_facts.length ? (
              <div className="mt-c-4">
                <FactListView items={doc.facts.pending_facts} cls="text-dt-ink-muted" />
              </div>
            ) : (
              <p className="mt-c-4 text-contract-body font-dt-sans text-dt-ink-muted">（无）</p>
            )}
          </div>
          {doc.facts.to_verify_items.length > 0 && (
            <div>
              <SubHead tone="warn">待核实事项</SubHead>
              <div className="mt-c-4">
                <FactListView items={doc.facts.to_verify_items} cls="text-dt-ink-muted" />
              </div>
            </div>
          )}
        </div>
      </SectionPanel>

      {/* 二、法律适用 */}
      <SectionPanel num={SECTION_NUMS.law} title={SECTION_TITLES.law} divider>
        <div className="space-y-c-16">
          {doc.law.groups.map((g) => (
            <div key={g.jurisdiction}>
              <p className="flex items-center gap-c-8 text-contract-caption font-dt-sans text-dt-ink">
                <span className={JUR_CHIP}>{g.label}</span>
                <span>法域适用</span>
              </p>
              <ul className="mt-c-8 space-y-c-8">
                {g.conclusions.map((c, i) => (
                  <ConclusionRow key={i} concl={c} byId={byId} />
                ))}
              </ul>
            </div>
          ))}
          {!doc.law.groups.length && (
            <p className="rounded-contract-md border-l-2 border-warn bg-warn/10 py-c-8 pl-c-16 pr-c-12 text-contract-body font-dt-sans text-dt-ink-muted">
              证据不足/未检索到适用依据：本次检索未命中与案情直接对应的现行有效法条，不给出法律适用结论。
            </p>
          )}
          {doc.law.insufficient_notes.map((n, i) => (
            <p key={i} className="text-contract-body font-dt-sans text-dt-ink-muted">
              · {n}
            </p>
          ))}
        </div>
      </SectionPanel>

      {/* 三、风险等级 */}
      <SectionPanel num={SECTION_NUMS.risk} title={SECTION_TITLES.risk} divider>
        <div className="space-y-c-8">
          <p className="flex flex-wrap items-center gap-c-8">
            <span className={`${RISK_LABEL} ${risk.cls}`}>
              风险等级：{doc.risk.level_label}
            </span>
            <span className="text-contract-caption font-dt-sans text-dt-ink-muted">
              （只基于已确认事实与检索依据判断，不构成必胜结论）
            </span>
          </p>
          <FactListView items={doc.risk.reasons} cls="text-dt-ink" />
          {(doc.risk.basis_facts.length > 0 || doc.risk.basis_citations.length > 0) && (
            <p className="text-contract-caption font-dt-sans text-dt-ink-muted">
              定级依据：已确认事实 {doc.risk.basis_facts.length} 条 · 检索法条{" "}
              {doc.risk.basis_citations.length} 条
            </p>
          )}
        </div>
      </SectionPanel>

      {/* 四、行动建议 */}
      <SectionPanel num={SECTION_NUMS.actions} title={SECTION_TITLES.actions} divider>
        <div className="space-y-c-16">
          <div>
            <SubHead>步骤</SubHead>
            <ol className="mt-c-4 space-y-c-4">
              {doc.actions.steps.map((s, i) => (
                <li key={i} className="text-contract-body font-dt-sans text-dt-ink">
                  {i + 1}. {s}
                </li>
              ))}
            </ol>
          </div>
          <div>
            <SubHead>争议解决路径与时效</SubHead>
            <div className="mt-c-8 grid grid-cols-1 gap-c-8 sm:grid-cols-2">
              {doc.actions.paths.map((p) => (
                <div
                  key={p.path}
                  className="rounded-contract-md border-l-2 border-dt-accent bg-dt-paper-raised py-c-8 pl-c-16 pr-c-12"
                >
                  <p className="text-contract-body font-dt-sans text-dt-ink">{p.path}</p>
                  <ul className="mt-c-8 space-y-c-4">
                    {p.steps.map((s, i) => (
                      <li key={i} className="text-contract-body font-dt-sans text-dt-ink-muted">
                        · {s}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-c-8 text-contract-caption font-dt-sans text-dt-ink">
                    时效提示：{p.limitation_note}
                  </p>
                </div>
              ))}
            </div>
          </div>
          <p className="rounded-contract-md border-l-2 border-warn bg-warn/10 py-c-8 pl-c-16 pr-c-12 text-contract-body font-dt-sans text-dt-ink-muted">
            资质边界：{doc.actions.restriction}
          </p>
        </div>
      </SectionPanel>
    </div>
  ) : null;

  // ---- 限制提示（段五：常驻不可关闭、视觉略降一级，不进折叠区）----
  const limitations = doc?.limitations;
  const limitationPanel = (
    <SectionPanel
      num={SECTION_NUMS.limitations}
      title={SECTION_TITLES.limitations}
      divider
      muted
      alwaysOpen
    >
      <div className="space-y-c-8">
        <p className="rounded-contract-md border-l-2 border-dt-rule bg-dt-paper-raised py-c-8 pl-c-16 pr-c-12 text-contract-body font-dt-sans">
          {limitations?.disclaimer ?? opinion.disclaimers?.[0] ?? ""}
        </p>
        {limitations?.assumptions && limitations.assumptions.length > 0 && (
          <div>
            <SubHead>本次用到的假设</SubHead>
            <div className="mt-c-4">
              <FactListView items={limitations.assumptions} cls="text-dt-ink-muted" />
            </div>
          </div>
        )}
        {(limitations?.to_verify_items ?? opinion.to_verify_items ?? []).length > 0 && (
          <div>
            <SubHead>未核实事项</SubHead>
            <div className="mt-c-4">
              <FactListView
                items={limitations?.to_verify_items ?? opinion.to_verify_items ?? []}
                cls="text-dt-ink-muted"
              />
            </div>
          </div>
        )}
        {limitations?.info_boundaries && limitations.info_boundaries.length > 0 && (
          <div>
            <SubHead>信息边界</SubHead>
            <div className="mt-c-4">
              <FactListView items={limitations.info_boundaries} cls="text-dt-ink-muted" />
            </div>
          </div>
        )}
      </div>
    </SectionPanel>
  );

  // ---- 通俗模式兼容：五段原文（限制提示除外）进可展开区 ----
  // legacy 文本流（无结构化 document 的旧数据）也套同一 editorial 字阶，避免裸文本。
  const legacySections = opinion.sections.filter((s) => !s.title.includes("限制提示"));
  const legacy = (
    <div>
      {opinion.risk_reasons.length > 0 && (
        <ul className="space-y-c-4 rounded-contract-md border-l-2 border-dt-rule bg-dt-paper-raised py-c-8 pl-c-16 pr-c-12">
          {opinion.risk_reasons.map((r, i) => (
            <li key={i} className="text-contract-body font-dt-sans text-dt-ink-muted">
              · {r}
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-c-16">
        {legacySections.map((s, i) => (
          <div key={i}>
            <div className="flex items-baseline gap-c-12">
              <span aria-hidden className="font-dt-mono text-contract-caption text-dt-accent uppercase">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="text-contract-h2 font-dt-serif text-dt-ink">{s.title}</h3>
            </div>
            <article className="mt-c-8 whitespace-pre-wrap text-contract-body font-dt-sans text-dt-ink">
              {s.content}
            </article>
            {s.citation_ids.length > 0 && (
              <p className="mt-c-8 text-contract-caption font-dt-sans text-dt-ink-muted">
                本段引用：
                {s.citation_ids.map((id) => {
                  const item = byId.get(id);
                  return item ? (
                    <CitationChip key={id} item={item} />
                  ) : (
                    <span
                      key={id}
                      className="ml-c-8 inline-block rounded-contract-xs border border-dt-rule px-c-8 py-0.5 font-dt-mono text-contract-caption text-dt-ink-muted"
                    >
                      {id}
                    </span>
                  );
                })}
              </p>
            )}
          </div>
        ))}
      </div>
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
    <section aria-label="法律意见书">
      {/* 页眉：主标题 serif+ink（保留 text-fg 供语义与测试）；风险小标签；口径徽章 */}
      <div className="flex flex-wrap items-center gap-c-8 pb-c-16">
        <h2 className="text-contract-h1 font-dt-serif text-fg">法律意见书（五段式）</h2>
        <span className={`${RISK_LABEL} ${risk.cls}`}>{risk.label}</span>
        <span className="chip bg-accent/15 text-accent-soft">
          {opinion.generation_mode === "server_llm" || opinion.mode === "server"
            ? "LLM 生成"
            : "模板组装（无 LLM）"}
        </span>
        <span className="chip border border-line text-fg-muted">AI 生成</span>
        {(opinion.generation_mode ?? "demo_template") === "demo_template" && (
          <span className="chip bg-warn/15 text-dt-ink">演示生成</span>
        )}
        <span
          className={`chip ${
            opinion.nli.status === "degraded"
              ? "bg-danger/15 text-dt-ink"
              : opinion.nli.status === "pass"
                ? "bg-ok/15 text-dt-ink"
                : "bg-warn/15 text-dt-ink"
          }`}
        >
          NLI：{opinion.nli.status === "pass" ? "一致" : opinion.nli.status === "degraded" ? "支撑不足·降级" : "未验证"}
        </span>
        <PlainToggle className="ml-auto" />
      </div>

      {opinion.demo_note && (
        <p className="mb-c-16 rounded-contract-md border-l-2 border-warn bg-warn/10 py-c-8 pl-c-16 pr-c-12 text-contract-body font-dt-sans text-dt-ink-muted">
          {opinion.demo_note}
        </p>
      )}

      {/* 五段正文（一~四）：通俗模式下白话在上、原文收进可展开区；专业态直出 */}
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

      {/* 五、限制提示：常驻、不可关闭（段五 muted，1px rule 分隔） */}
      <div>{limitationPanel}</div>

      {/* 全局免责声明：本页 1 处，文末 1px rule 上，不可隐藏/折叠/缩小 */}
      <div className="mt-c-24 border-t border-dt-rule pt-c-16">
        <LegalDisclaimer />
      </div>
    </section>
  );
}
