# -*- coding: utf-8 -*-
"""阶段 I：补录 CN《劳动争议调解仲裁法》（flk 官源，bbbs=2c909fdd678bf17901678bf64f28039d）。

沿用现有管道：fetch_law → normalize → 写单法 JSON（data/official/CN_{bbbs}.json）。
与管道 run() 的合并逻辑兼容（合并时按 id upsert 取更长正文）。

注意：split_cn_articles 既有口径会在条尾带章节标题（如「第五章附则」），
本脚本沿用同一口径保持库内一致（现有库 171 条同现象）。
"""
import json
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from app.data_pipeline.cn_flk import CnFlkSource
from app.data_pipeline.normalizer import normalize, validate

BBBS = "2c909fdd678bf17901678bf64f28039d"
TITLE = "中华人民共和国劳动争议调解仲裁法"
OUT_DIR = BASE_DIR / "data" / "official"


def main() -> int:
    src = CnFlkSource()
    raw = src.fetch_law(TITLE, tag=None)
    print(f"[fetch] {raw.title}: {len(raw.articles)} 条, status={raw.status}, "
          f"promulgation={raw.promulgation_date}, effective={raw.effective_date}")
    print(f"[meta] source_id={raw.source_id} url={raw.source_url}")

    stats = normalize(raw)
    rep = validate(stats)
    print(f"[normalize] {len(stats)} 条 Statute; dup={rep['duplicate_ids'] or '无'} "
          f"too_short={rep['too_short'] or '无'}")

    # 关键条文抽查（仲裁时效/前置/受理范围）
    for want in ("第二条", "第五条", "第二十七条", "第五十条"):
        hit = [s for s in stats if s.article_no == want]
        print(f"  · {want}: {'OK' if hit else 'MISSING'} "
              f"{hit[0].id if hit else ''} len={len(hit[0].text) if hit else 0}")

    law_file = OUT_DIR / f"CN_{BBBS}.json"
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
