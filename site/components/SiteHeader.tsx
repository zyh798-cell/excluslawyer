import Link from "next/link";

export default function SiteHeader() {
  return (
    <header className="h-16 border-b border-dt-rule">
      <div className="mx-auto flex h-full max-w-[1120px] items-center justify-between px-c-24">
        <Link href="/" className="font-dt-serif text-contract-h2 tracking-tight text-dt-ink">
          <span aria-hidden="true">✳︎</span> EXCLUSLAWYER
        </Link>
        <nav aria-label="主导航" className="flex items-center gap-c-24 text-contract-caption text-dt-ink-muted">
          <a href="/#capability" className="dt-hover hover:bg-dt-accent/5">
            能力
          </a>
          <Link href="/demo" className="dt-hover hover:bg-dt-accent/5">
            演示
          </Link>
          <a
            href="https://github.com/zyh798-cell/excluslawyer"
            target="_blank"
            rel="noreferrer"
            className="dt-hover hover:bg-dt-accent/5"
          >
            源码
          </a>
        </nav>
      </div>
    </header>
  );
}
