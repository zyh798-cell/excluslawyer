import { LEGAL_DISCLAIMER } from "@/lib/disclaimer";

const OFFICIAL_DOMAINS = [
  "flk.npc.gov.cn",
  "laws.e-gov.go.jp",
  "law.go.kr",
  "sso.agc.gov.sg",
];

export default function SiteFooter() {
  return (
    <footer className="mt-c-64 border-t border-dt-rule">
      <div className="mx-auto max-w-[1120px] px-c-24 py-c-32">
        <div className="flex flex-col gap-c-16 md:flex-row md:justify-between">
          <p className="font-dt-mono text-contract-caption text-dt-ink-muted">
            许可：代码 AGPL-3.0 · 数据集 CC BY-NC 4.0
          </p>
          <p className="font-dt-mono text-contract-caption text-dt-ink-muted">
            官源白名单：{OFFICIAL_DOMAINS.join(" · ")}
          </p>
        </div>
        <p className="mt-c-24 border-t border-dt-rule pt-c-16 text-contract-caption text-dt-ink-muted">
          {LEGAL_DISCLAIMER}
        </p>
        <p className="mt-c-8 font-dt-mono text-contract-caption uppercase tracking-widest text-dt-ink-muted">
          演示为真实响应快照回放，非实时推理
        </p>
      </div>
    </footer>
  );
}
