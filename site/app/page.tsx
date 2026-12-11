import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import Reveal from "@/components/Reveal";
import CountUp from "@/components/CountUp";
import DrawLine from "@/components/DrawLine";
import { LANDING_EXCERPT } from "@/lib/landing-excerpt";
import { BASE_PATH as BASE, LOCAL_DEPLOY_URL } from "@/lib/site-config";

const METRICS = [
  { value: 7147, countUp: true, label: "官源条文", note: "四法域原文与时效状态逐条入库" },
  { value: 4, countUp: false, label: "法域", note: "CN / JP / KR / SG，双 schema 分层" },
  {
    value: 5,
    countUp: false,
    label: "段式意见书",
    note: "事实认定 / 法律适用 / 风险等级 / 行动建议 / 限制提示",
  },
];

const JURISDICTIONS = [
  {
    code: "CN",
    name: "中国",
    count: 2392,
    domain: "flk.npc.gov.cn",
    note: "大陆法系，国家法律法规数据库现行条文。",
  },
  {
    code: "JP",
    name: "日本",
    count: 2610,
    domain: "laws.e-gov.go.jp",
    note: "大陆法系，e-Gov 法令 API 全文 XML。",
  },
  {
    code: "KR",
    name: "韩国",
    count: 1856,
    domain: "law.go.kr",
    note: "大陆法系，国家法令信息中心正文。",
  },
  {
    code: "SG",
    name: "新加坡",
    count: 289,
    domain: "sso.agc.gov.sg",
    note: "普通法系，单独判例层，不与大陆法系共用 schema。",
  },
];

const STACK: Array<{ group: string; rows: Array<[string, string]> }> = [
  {
    group: "前端",
    rows: [
      ["Next.js", "14.2.5"],
      ["React", "18.3.1"],
      ["Tailwind CSS", "3.4.19"],
      ["TypeScript", "5.9.3"],
    ],
  },
  {
    group: "后端",
    rows: [
      ["Python", "3.13.12"],
      ["FastAPI", "0.165.1"],
      ["LangGraph", "1.2.25"],
      ["Uvicorn", "0.55.0"],
    ],
  },
  {
    group: "检索",
    rows: [
      ["pymilvus", "3.0.4"],
      ["milvus-lite", "3.2.2"],
      ["官源条文", "7147 条"],
    ],
  },
  {
    group: "模型",
    rows: [
      ["sentence-transformers", "6.3.0"],
      ["BGE-M3", "BGEM3Embedder（权重未标版本）"],
    ],
  },
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        {/* 首屏 */}
        <section className="mx-auto max-w-[1120px] px-c-24 pt-c-64">
          <p className="font-dt-mono text-contract-caption uppercase tracking-[0.08em] text-dt-ink-muted">
            MULTI-JURISDICTION LEGAL REASONING · v0.1.0
          </p>
          <h1 className="mt-c-24 font-dt-serif text-contract-display text-dt-ink">
            不止检索条文。
            <br />
            Beyond retrieval.
          </h1>
          <p className="mt-c-24 max-w-[640px] text-contract-body text-dt-ink-muted">
            四法域官源驱动的法律推理引擎，输出可核对的五段式意见书。
          </p>
          <p className="mt-c-24">
            <Link
              href={`${BASE}/demo`}
              className="dt-hover border-b border-dt-accent font-dt-mono text-contract-caption text-dt-ink hover:bg-dt-accent/5"
            >
              看一段真实回放 →
            </Link>
          </p>
          <p className="mt-c-16">
            <a
              href={LOCAL_DEPLOY_URL}
              target="_blank"
              rel="noreferrer"
              className="dt-hover border-b border-dt-rule font-dt-mono text-contract-caption text-dt-ink-muted hover:bg-dt-accent/5 hover:text-dt-ink"
            >
              本地跑完整版 →
            </a>
          </p>
        </section>

        {/* 指标三栏 */}
        <section className="mx-auto mt-c-64 max-w-[1120px] px-c-24">
          <Reveal index={0}>
            <div className="grid grid-cols-1 gap-c-32 border-t border-dt-rule pt-c-32 md:grid-cols-3">
              {METRICS.map((m, i) => (
                <div key={m.label} className={i === 0 ? "" : "md:border-l md:border-dt-rule md:pl-c-32"}>
                  <p className="font-dt-mono text-contract-h1 tabular-nums text-dt-ink">
                    {m.countUp ? <CountUp value={m.value} /> : <span className="tabular-nums">{m.value}</span>}
                  </p>
                  <p className="mt-c-8 text-contract-caption text-dt-ink-muted">{m.label}</p>
                  <p className="mt-c-8 text-contract-caption text-dt-ink-muted">{m.note}</p>
                </div>
              ))}
            </div>
          </Reveal>
          <p className="mt-c-32 border-t border-dt-rule pt-c-16 font-dt-mono text-contract-caption uppercase tracking-[0.08em] text-dt-ink-muted">
            OFFICIAL SOURCES ONLY · CN JP KR SG · AGPL-3.0
          </p>
        </section>

        {/* 四法域矩阵 */}
        <section id="capability" className="mx-auto mt-c-64 max-w-[1120px] px-c-24">
          <Reveal index={0}>
            <h2 className="font-dt-serif text-contract-h2 text-dt-ink">四法域 · 官源分层</h2>
          </Reveal>
          {/* 整列作为 grid item：items-stretch 让四列等高；1px 竖线挂在列容器自身，由最高列撑满；底部横 rule 收口 */}
          <div className="mt-c-24 grid grid-cols-1 items-stretch gap-c-24 border-b border-dt-rule md:grid-cols-4 md:gap-0">
            {JURISDICTIONS.map((j, i) => (
              <Reveal
                key={j.code}
                index={i}
                className={i === 0 ? "h-full md:pr-c-24" : "h-full md:border-l md:border-dt-rule md:pl-c-24 md:pr-c-24"}
              >
                <div className="flex h-full flex-col">
                  <p className="border-l-2 border-dt-accent pl-c-8 font-dt-mono text-contract-caption text-dt-ink">
                    {j.code}
                  </p>
                  <p className="mt-c-8 font-dt-serif text-contract-h2 text-dt-ink">{j.name}</p>
                  <p className="mt-c-8 font-dt-mono text-contract-h1 tabular-nums text-dt-ink">
                    <CountUp value={j.count} />
                  </p>
                  <p className="mt-c-8 font-dt-mono text-contract-caption text-dt-ink-muted">{j.domain}</p>
                  <p className="mt-c-8 text-contract-caption text-dt-ink-muted">{j.note}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* 五段式示意 */}
        <section className="mx-auto mt-c-64 max-w-[1120px] px-c-24">
          <div className="flex items-baseline justify-between">
            <h2 className="font-dt-serif text-contract-h2 text-dt-ink">五段式意见书 · 节选</h2>
            <span className="font-dt-mono text-contract-caption uppercase text-dt-ink-muted">节选</span>
          </div>
          <div className="mt-c-24">
            <DrawLine label="五段式意见书段间细线" />
          </div>
          <div data-five-section-block>
            {LANDING_EXCERPT.map((row, idx) => (
              <Reveal key={row.num} index={idx}>
                <div className="grid grid-cols-1 gap-c-8 border-b border-dt-rule py-c-16 md:grid-cols-[48px_180px_1fr] md:gap-c-24">
                  <p className="w-fit border-l-2 border-dt-accent pl-c-8 font-dt-mono text-contract-caption uppercase text-dt-ink">
                    {row.num}
                  </p>
                  <p className="font-dt-serif text-contract-body text-dt-ink">{row.title}</p>
                  <p
                    className={`whitespace-pre-line leading-[1.8] text-dt-ink-muted ${
                      row.num === "02" ? "font-dt-mono text-[14px]" : "font-dt-sans text-contract-body"
                    }`}
                  >
                    {row.excerpt}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
          <div className="mt-c-16">
            <Link
              href={`${BASE}/demo`}
              className="dt-hover border-b border-dt-accent font-dt-mono text-contract-caption text-dt-ink hover:bg-dt-accent/5"
            >
              看完整意见书 →
            </Link>
          </div>
        </section>

        {/* 技术栈 */}
        <section className="mx-auto mt-c-64 max-w-[1120px] px-c-24">
          <h2 className="font-dt-serif text-contract-h2 text-dt-ink">技术栈 · 实测版本</h2>
          <Reveal index={0}>
            <div className="mt-c-24 grid grid-cols-1 gap-c-32 border-t border-dt-rule pt-c-32 md:grid-cols-2">
              {STACK.map((col) => (
                <div key={col.group}>
                <p className="font-dt-mono text-contract-caption uppercase tracking-widest text-dt-ink-muted">
                  {col.group}
                </p>
                <dl className="mt-c-16">
                  {col.rows.map(([name, version]) => (
                    <div key={name} className="flex justify-between gap-c-16 border-b border-dt-rule py-c-8 font-dt-mono text-contract-caption">
                      <dt className="text-dt-ink">{name}</dt>
                      <dd className="text-right text-dt-ink-muted">{version}</dd>
                    </div>
                  ))}
                </dl>
                </div>
              ))}
            </div>
          </Reveal>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
