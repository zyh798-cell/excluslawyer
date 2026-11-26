# -*- coding: utf-8 -*-
"""阶段 I：补录 SG《Limitation Act 1959》（sso.agc.gov.sg 官源，短码 LA1959）。

背景：SSO 对 PDF/AJAX 懒加载端点间歇性 AWS WAF 202 挑战。正文通过
/Details/GetLazyLoadContent 懒加载片段（ll_0/1/2_*.html）+ 主页前 4 条
（LA1959_fresh.html）离线解析获得，35 条齐全（pr16/pr30 为 Repealed 条款，
以 prov1Rep 标注）。本脚本不再联网，直接读 _raw 缓存解析入库。

沿用现有管道：normalize → validate → 写单法 JSON（data/official/SG_LA1959.json），
与管道 run() 的合并逻辑兼容（按 id upsert 取更长正文）。

法条口径：
- 现行有效版本 = SSO Current 视图（ValidDate 2022-04-01 起，timeline 末项）；
- 标题用官源标题 "Limitation Act 1959"（Cap 163；1985 为 Revised Edition，
  用户任务书所称 "Limitation Act 1985" 即指本法现行修订版）；
- 废止条款（16/30）status 仍随整法 effective，text 保留 [Repealed by ...] 标注。
"""
import json
import re
import sys
from pathlib import Path

import html as html_mod

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from bs4 import BeautifulSoup  # noqa: E402

from app.data_pipeline.base import RawArticle, RawLaw  # noqa: E402
from app.data_pipeline.normalizer import normalize, validate  # noqa: E402

RAW_DIR = BASE_DIR / "data" / "official" / "_raw"
OUT_DIR = BASE_DIR / "data" / "official"

TITLE = "Limitation Act 1959"
ACT_CODE = "LA1959"
SOURCE_URL = "https://sso.agc.gov.sg/Act/LA1959"


def _clean(s: str) -> str:
    return re.sub(r"\s+", " ", html_mod.unescape(s)).strip()


def extract_provisions(html_text: str) -> dict[str, RawArticle]:
    """DOM 解析：div.prov1（现行）/ div.prov1Rep（废止标注）。"""
    soup = BeautifulSoup(html_text, "lxml")
    out: dict[str, RawArticle] = {}

    for div in soup.select("div.prov1"):
        hdr = div.select_one("td.prov1Hdr")
        txt = div.select_one("td.prov1Txt")
        if hdr is None or txt is None:
            continue
        m = re.match(r"pr(\d+[A-Z]?)-", hdr.get("id", ""))
        if not m:
            continue
        no = m.group(1)
        title = _clean(hdr.get_text(" ", strip=True))
        body = _clean(txt.get_text(" ", strip=True))
        if not body:
            continue
        key = f"{no}."
        if key not in out or len(body) > len(out[key].text):
            out[key] = RawArticle(article_no=key, text=body, caption=title)

    for div in soup.select("div.prov1Rep"):
        m = re.match(r"pr(\d+[A-Z]?)-", div.get("id", ""))
        if not m:
            continue
        no = m.group(1)
        rt = div.select_one("td.prov1RepText")
        body = _clean(rt.get_text(" ", strip=True)) if rt else ""
        key = f"{no}."
        if key not in out:
            out[key] = RawArticle(article_no=key, text=body, caption="(Repealed)")
    return out


def main() -> int:
    # 1) 合并主页前 4 条 + 懒加载片段（同号保留更长正文）
    by_no: dict[str, RawArticle] = {}
    for fn in ("LA1959_fresh.html", "ll_0_a629cdbb.html",
               "ll_1_3bae6d2e.html", "ll_2_ca589cc9.html"):
        p = RAW_DIR / fn
        if not p.exists():
            print(f"[warn] 缺少缓存片段 {fn}，跳过")
            continue
        for no, art in extract_provisions(p.read_text(encoding="utf-8", errors="replace")).items():
            if no not in by_no or len(art.text) > len(by_no[no].text):
                by_no[no] = art

    def numkey(k: str) -> tuple[int, str]:
        mm = re.match(r"(\d+)([A-Z]?)", k)
        return (int(mm.group(1)), mm.group(2))

    articles = [by_no[k] for k in sorted(by_no, key=numkey)]
    print(f"[parse] {len(articles)} 条（主页前4条 + 懒加载片段并集）")

    # 2) 完整性校验：1-35 + 6A/24A/24B/24C，废止 16/30 保留标注
    expect = {f"{i}." for i in range(1, 30)} | {"6A.", "24A.", "24B.", "24C."} | {f"{i}." for i in (30, 31, 32, 33, 34, 35)}
    got = set(by_no)
    missing = sorted(expect - got, key=numkey)
    extra = sorted(got - expect, key=numkey)
    if missing:
        print(f"[FATAL] 缺条: {missing}")
        return 1
    if extra:
        print(f"[warn] 额外条号: {extra}")
    repealed = [no for no, a in by_no.items() if a.caption == "(Repealed)"]
    print(f"[check] 缺号={missing or '无'} 废止标注={repealed}")

    # 3) 时效核心条款抽查
    for want in ("6.", "9.", "24.", "24A.", "26.", "29."):
        a = by_no.get(want)
        print(f"  · s{want.rstrip('.')}: {'OK' if a else 'MISSING'} len={len(a.text) if a else 0}")

    # 4) 沿革时间线（主页 global-vars timelineItems，官方 Historical 版本链接）
    main_html = (RAW_DIR / "LA1959_fresh.html").read_text(encoding="utf-8", errors="replace")
    history: list[str] = []
    for m in re.finditer(
        r"/Act/LA1959/Historical/(\d{8})\?DocDate=(\d{8})&amp;ValidDate=(\d{8})", main_html
    ):
        valid, doc = m.group(3), m.group(2)
        history.append(
            f"{valid[:4]}-{valid[4:6]}-{valid[6:8]} 版本（文件日 {doc[:4]}-{doc[4:6]}-{doc[6:8]}）"
        )
    history = list(dict.fromkeys(history))
    print(f"[history] {len(history)} 个历史版本")

    raw = RawLaw(
        source="sg_sso",
        source_id=ACT_CODE,
        title=TITLE,
        jurisdiction="SG",
        language="en",
        law_level="Act",
        promulgation_date="1959",
        effective_date=None,  # SSO Current 视图未给单一施行日；沿革见 amended_history
        status="effective",  # SSO Current 视图 = 现行有效
        amended_history=history[:20],
        source_url=SOURCE_URL,
        articles=articles,
    )

    stats = normalize(raw)
    rep = validate(stats)
    print(f"[normalize] {len(stats)} 条 Statute; dup={rep['duplicate_ids'] or '无'} "
          f"too_short={rep['too_short'] or '无'}")
    print(f"[quality] total={rep['total']} avg_len={rep['avg_text_len']} "
          f"gaps={rep['numbering_gaps'] or '无'}")

    # 关键 id 形态确认（应为 SG-LA1959-6 等）
    for want in ("SG-LA1959-6", "SG-LA1959-9", "SG-LA1959-24", "SG-LA1959-26"):
        hit = [s for s in stats if s.id == want]
        print(f"  · {want}: {'OK' if hit else 'MISSING'}")

    law_file = OUT_DIR / f"SG_{ACT_CODE}.json"
    law_file.write_text(
        json.dumps(
            {
                "law": {
                    "title": raw.title,
                    "source": raw.source,
                    "source_id": raw.source_id,
                    "jurisdiction": raw.jurisdiction,
                    "language": raw.language,
                    "promulgation_date": raw.promulgation_date,
                    "effective_date": raw.effective_date,
                    "status": raw.status,
                    "amended_history": raw.amended_history,
                    "source_url": raw.source_url,
                    "article_count": len(raw.articles),
                },
                "statutes": [s.model_dump() for s in stats],
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"[write] {law_file} ({len(stats)} 条)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
