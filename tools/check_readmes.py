"""Cross-language README consistency checker for EXCLUSLAWYER."""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = ["README.md", "README.zh-CN.md", "README.ja.md", "README.ko.md"]

REQUIRED_SECTIONS = 14

# numbers that must appear identically in every language.
# Format: (semantic_key, literal). The key names the statistic so a literal
# shared by two different metrics (e.g. 0.35 is both the retrieval semantic
# gate and the lexical-support threshold) is never silently reused for the
# wrong metric.
SHARED_TOKENS = [
    # statute corpus (per-jurisdiction article counts)
    ("corpus-total", "7,147"),
    ("corpus-cn", "2,392"),
    ("corpus-jp", "2,610"),
    ("corpus-kr", "1,856"),
    ("corpus-sg", "289"),
    # test baselines (backend 265/4, frontend 105/2, collected 269/107)
    ("pytest-passed", "265"),
    ("pytest-skipped", "4 skipped"),
    ("vitest-passed", "105"),
    ("vitest-skipped", "2 skipped"),
    ("pytest-collected", "269"),
    ("vitest-collected", "107"),
    ("failed-count", "0 failed"),
    ("golden-behaviour", "100 / 100"),
    # quality gates. The two names below are historical metric keys: the
    # "fabricated citation rate" is a citation-ID existence check and the
    # "lexical support check" is a character/word-overlap heuristic, not
    # semantic NLI. Keys are kept for report compatibility.
    ("fabricated-citation-rate", "0 %"),
    ("fabricated-citation-threshold", "≤ 3 %"),
    ("citation-recall-threshold", "≥ 98 %"),
    ("lexical-support-threshold", "≥ 90 %"),
    ("timeliness-threshold", "≥ 99 %"),
    # retrieval admission gates (backend/app/rag/retriever.py)
    ("gate-overlap-0.08", "0.08"),
    ("gate-semantic-0.35", "0.35"),
    # build and performance
    ("build-exit", "exit 0"),
    ("route-size", "30.3 kB"),
    ("first-load", "140 kB"),
    ("lighthouse-perf", "0.99"),
    ("lighthouse-a11y", "1.00"),
    ("lcp-home", "2.0 s"),
    ("lcp-trial", "1.9 s"),
    ("tbt-home", "90 ms"),
    ("tbt-trial", "50 ms"),
    # knowledge graph snapshot (nodes / edges), glossary, brand assets
    ("kg-nodes", "55"),
    ("kg-edges", "64"),
    ("glossary-terms", "26"),
    ("logo-size", "120"),
    ("favicon-sizes", "16 / 24 / 32"),
    # versions
    ("release", "v0.1.3"),
    ("python-version", "3.13.14"),
    ("node-version", "22.22.2"),
    ("next-version", "14.2.5"),
    ("react-version", "18.3.1"),
    ("ts-version", "5.5.3"),
    ("pytest-version", "9.2.0"),
    ("vitest-version", "2.1.9"),
    # licensing
    ("code-license", "AGPL-3.0"),
    ("dataset-license", "CC BY-NC 4.0"),
]

# The knowledge-graph counts must be stated as nodes and edges, never bare.
KG_COUNT_LABELS = [
    ("kg-nodes", "55", ("node", "节点", "ノード", "노드")),
    ("kg-edges", "64", ("edge", "边", "エッジ", "엣지")),
]

DOC_LINKS = [
    "docs/architecture.md", "docs/scenario-entry.md", "docs/plain-explain.md",
    "docs/mock-court.md", "docs/mock-trial.md", "docs/eval.md",
    "docs/regression-report.md", "docs/known-issues.md", "docs/deployment.md",
    "docs/data-sources.md",
    "docs/banner.svg", "docs/logo.svg", "docs/favicon.svg", "assets/logo.svg",
    "LICENSE",
]

EMOJI = re.compile(
    "[\U0001F300-\U0001FAFF\U0001F1E6-\U0001F1FF]"
)


def headings(text):
    return [h.strip() for h in re.findall(r"^#{1,3}\s+(.+)$", text, re.M)]


def check_corruption(text, name):
    issues = []
    if "\ufffd" in text:
        for i, line in enumerate(text.split("\n"), 1):
            if "\ufffd" in line:
                issues.append(f"{name}:{i} replacement char")
    # latin word glued between CJK chars
    for i, line in enumerate(text.split("\n"), 1):
        for m in re.finditer(r"[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af][A-Za-z]{2,}[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]", line):
            ctx = line[max(0, m.start() - 25):m.end() + 25]
            latin = re.search(r"[A-Za-z]+", m.group())
            latin = latin.group() if latin else ""
            if latin in ("schema", "localStorage", "untrusted_data", "interrupt", "resume",
                             "prefers", "reduce", "SQLite", "Milvus", "Lite", "Standalone", "NumPy",
                             "Neo4j", "Redis", "MinIO", "Celery", "Docker", "Compose", "Playwright",
                             "Chromium", "Lighthouse", "pytest", "vitest", "reportlab", "pypdf",
                             "pymilvus", "Tailwind", "TypeScript", "React",
                             "FastAPI", "Pydantic", "LangGraph", "AntV", "lucide", "Next", "Node",
                             "Python", "REST", "SSE", "NLI", "OCR", "PDF", "API", "NPM", "MD", "BYOK",
                             "BYOK", "API", "SSE", "REST", "PDF", "MD", "BGE", "M3", "reranker", "pymilvus", "numpy", "reportlab", "pypdf", "LangGraph", "checkpoint", "sqlite", "Lighthouse", "Playwright", "Chromium", "Tailwind", "TypeScript", "React", "FastAPI", "Pydantic", "Neo4j", "Redis", "MinIO", "Celery", "Docker", "Compose", "Next", "Node", "Python", "NLI", "OCR", "BYOK", "RAG", "UI", "GitHub", "LLM", "NP"):
                continue
            issues.append(f"{name}:{i} mixed-script {m.group()!r} :: {ctx}")
    return issues


def main():
    problems = []
    contents = {}
    for f in FILES:
        p = os.path.join(ROOT, f)
        if not os.path.exists(p):
            problems.append(f"MISSING FILE {f}")
            continue
        text = open(p, encoding="utf-8").read()
        contents[f] = text

        problems += check_corruption(text, f)

        h2 = re.findall(r"^##\s+(.+)$", text, re.M)
        if len(h2) < REQUIRED_SECTIONS:
            problems.append(f"{f}: only {len(h2)} level-2 sections (expect >= {REQUIRED_SECTIONS})")

        # badge / number parity
        for key, tok in SHARED_TOKENS:
            if tok not in text:
                problems.append(f"{f}: missing shared token {key!r} (literal {tok!r})")

        # knowledge-graph counts must carry a node/edge label next to them
        for key, num, labels in KG_COUNT_LABELS:
            for m in re.finditer(re.escape(num), text):
                window = text[max(0, m.start() - 40): m.end() + 40]
                if not any(lb in window for lb in labels):
                    problems.append(
                        f"{f}: {key} {num!r} lacks a node/edge label :: {window!r}")

        # link targets must exist
        for link in re.findall(r"\]\(([^)]+)\)", text):
            if link.startswith(("http://", "https://", "#", "mailto:")):
                continue
            target = os.path.join(ROOT, link.split("#")[0])
            if not os.path.exists(target):
                problems.append(f"{f}: dead link -> {link}")

        # internal anchors must resolve
        anchors = set()
        for h in headings(text):
            slug = re.sub(r"[^\w\s-]", "", h.lower()).strip().replace(" ", "-")
            slug = re.sub(r"-+", "-", slug).replace("--", "-")
            anchors.add(slug)
            anchors.add(re.sub(r"-", "", slug))
        for a in re.findall(r"\]\(#([^)]+)\)", text):
            if a not in anchors and a.replace("-", "") not in {x.replace("-", "") for x in anchors}:
                problems.append(f"{f}: unresolved anchor #{a}")

        # emoji ban
        for m in EMOJI.finditer(text):
            problems.append(f"{f}: emoji {m.group()!r} near {text[max(0,m.start()-30):m.start()+30]!r}")

        # svg reference
        if 'src="docs/banner.svg"' not in text:
            problems.append(f"{f}: banner not referenced via <img>")

    # parity of badge set
    badge_sets = {f: set(re.findall(r'img\.shields\.io/badge/([^"]+)', t)) for f, t in contents.items()}
    base = badge_sets[FILES[0]]
    for f, s in badge_sets.items():
        if s != base:
            problems.append(f"{f}: badge set differs from master ({len(s)} vs {len(base)})")

    # per-file summary, one line each: lines, table rows, H2, badges
    for f, t in contents.items():
        rows = len([l for l in t.split("\n") if l.strip().startswith("|")])
        badges = len(re.findall(r'img\.shields\.io/badge/', t))
        h2 = len(re.findall(r'^##\s', t, re.M))
        print(f"{f}: {len(t.splitlines())} lines, {rows} table rows, "
              f"{h2} H2, {badges} badges")

    # documentation table parity: the same real docs files, no extras, no missing
    doc_set = {d for d in DOC_LINKS if d.startswith("docs/") and d.endswith(".md")}
    for f, t in contents.items():
        linked = {m for m in re.findall(r"\]\((docs/[^)#]+\.md)\)", t)}
        missing = doc_set - linked
        extra = linked - doc_set
        if missing:
            problems.append(f"{f}: documentation table missing {sorted(missing)}")
        if extra:
            problems.append(f"{f}: documentation table references non-whitelisted {sorted(extra)}")

    print()
    if problems:
        print(f"PROBLEMS ({len(problems)}):")
        for p in problems:
            print("  -", p)
        sys.exit(1)
    print("ALL CHECKS PASSED")


if __name__ == "__main__":
    main()
