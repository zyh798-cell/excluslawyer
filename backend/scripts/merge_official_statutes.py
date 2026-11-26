# -*- coding: utf-8 -*-
"""阶段 I：离线合并官源单法 JSON → official_statutes.json → 灌向量库。

与 pipeline.run() 的合并逻辑完全一致（扫描 data/official/*.json 单法文件，
按 id upsert 取更长正文），但不触发网络抓取。用于新增单法 JSON 落地后的
合并入库（CN_2c909fdd...json 劳动争议调解仲裁法 / SG_LA1959.json 时效法）。

用法（backend/ 目录下）：
    python scripts/merge_official_statutes.py [--ingest]
"""
import argparse
import json
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from app.models.schemas import Statute  # noqa: E402

DATA_DIR = BASE_DIR / "data" / "official"


def merge() -> list[Statute]:
    merged_map: dict[str, Statute] = {}
    files = sorted(DATA_DIR.glob("*.json"))
    for f in files:
        if f.name in ("official_statutes.json", "pipeline_report.json"):
            continue
        try:
            blob = json.loads(f.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            continue
        for item in blob.get("statutes", []):
            s = Statute(**item)
            if s.id not in merged_map or len(s.text) > len(merged_map[s.id].text):
                merged_map[s.id] = s
    return list(merged_map.values())


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ingest", action="store_true", help="合并后灌入向量库（hash 兜底）")
    args = ap.parse_args()

    statutes = merge()
    merged = DATA_DIR / "official_statutes.json"
    merged.write_text(
        json.dumps([s.model_dump() for s in statutes], ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"[merge] {len(statutes)} 条 -> {merged}")

    # 分法域统计
    by_jur: dict[str, int] = {}
    by_law: dict[str, int] = {}
    for s in statutes:
        by_jur[s.jurisdiction] = by_jur.get(s.jurisdiction, 0) + 1
        key = f"{s.jurisdiction}｜{s.law_title}"
        by_law[key] = by_law.get(key, 0) + 1
    print("[by_jurisdiction]", json.dumps(by_jur, ensure_ascii=False))
    print("[by_law]")
    for k in sorted(by_law):
        print(f"  {k}: {by_law[k]}")

    # 新增两法确认
    for want in ("CN-LDZC-27", "CN-LDZC-50", "SG-LA1959-6", "SG-LA1959-9"):
        hit = [s for s in statutes if s.id == want]
        print(f"  · {want}: {'OK' if hit else 'MISSING'}")

    if args.ingest:
        from app.rag.embedder import HashingEmbedder
        from app.rag.retriever import Retriever
        from app.rag.vector_store import NumpyVectorStore
        from scripts.ingest_cn import ingest_statutes

        store = NumpyVectorStore(path=BASE_DIR / "data" / "vector_official.pkl")
        n = ingest_statutes(statutes, HashingEmbedder(), store)
        store.flush()
        print(f"[ingest] {n} 条 -> data/vector_official.pkl")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
