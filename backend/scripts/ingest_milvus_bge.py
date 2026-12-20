"""BGE-M3 → Milvus Lite 灌库脚本（1024 维真实语义向量）。

与 scripts/ingest_cn.py 的分工：

- ``ingest_cn.py`` 走 ``get_embedder()``（auto：能降级到 256 维哈希兜底），
  用于种子数据快速灌入；
- 本脚本**强制**使用 ``BGEM3Embedder``（1024 维），把官源法条库
  （``data/official/official_statutes.json``）灌进 Milvus Lite，
  用于线上检索质量（跨法域 CN/JP/KR/SG 语义召回）。

设计约束（与后端运行时对齐）：

- collection 名从 ``app.config.settings.collection_name`` 读取（``lex_statutes``），
  不新造名字，避免与后端检索侧分裂成两个 collection；
- 维度由 BGE-M3 实测得出（``embedder.dim`` = 1024），不写死；
- Milvus URI 默认用仓库内 ``backend/data/milvus_lite.db``（与后端运行时同一份库）；
- 环境依赖 ``HF_HOME`` / ``HF_HUB_OFFLINE`` 走 .env / shell 级配置（示例见 .env.example）。

用法（在 backend/ 目录下）::

    # HF 缓存 / 离线变量见 .env.example 注释示例（可选，不设用系统默认缓存）
    # export HF_HUB_OFFLINE=1

    python scripts/ingest_milvus_bge.py --limit 32            # 小批量试灌
    python scripts/ingest_milvus_bge.py --limit 32 --reset    # 清空重建后试灌
    python scripts/ingest_milvus_bge.py                       # 全量灌库

注意：``--reset`` 会 drop collection 再重建，属破坏性操作，勿对正式库误用。

pymilvus 3.x 差异（3.0.3 回归实测，已同步进 ``app/rag/vector_store.py``）：

1. Milvus Lite 被拆为独立包 ``milvus-lite``，``pymilvus`` 本体不再附带；
   仅装 pymilvus 时连接本地 db 会报
   "milvus-lite is required for local database connections"。
2. ``MilvusClient(uri=...)`` 要求 db 文件的父目录已存在，否则报
   "Open local milvus failed, dir ... not exists"。
3. ``create_index`` 的 ``index_params`` 由 dict 改为 ``IndexParams`` 实例
   （``validate_param`` 强校验，传 dict 直接抛 ParamError）；
   ``IndexParams`` 只能从 ``pymilvus.milvus_client.index`` 子模块导入。
4. ``flush()`` 在 Windows 上有 ``manifest.json.tmp -> manifest.json`` 的
   文件竞态（WinError 183）；``MilvusVectorStore.flush()`` 本就是空操作，
   故本脚本不主动 flush，Milvus Lite 自身会持久化。
5. 重开已有 db 时 collection 处于 released 状态，search/get 前必须
   ``load_collection``。

**score 口径**：Milvus 的 COSINE 度量返回 ``1 - 余弦``（越小越相似），
与本项目「越大越相似」的余弦口径相反；已统一改用 **IP（内积）** 度量，
向量写入前 L2 归一化 ⇒ 内积 == 余弦，``search`` 出口直接返回相似度。

本脚本的建库路径与后端运行时**完全一致**（统一走
``app.rag.vector_store.MilvusVectorStore.__init__``），不再自行搭建库逻辑。
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))  # 允许直接 python scripts/ingest_milvus_bge.py 运行

from app.config import settings  # noqa: E402
from scripts.ingest_cn import (  # noqa: E402
    load_statutes,
    statutes_to_rows,
)

#: 官源法条库（7147 条唯一 ID 的官方合并库）
DEFAULT_INPUT = BASE_DIR / "data" / "official" / "official_statutes.json"

#: Milvus Lite 数据库文件：仓库内 backend/data/milvus_lite.db（与后端运行时一致）
DEFAULT_MILVUS_URI = str(Path(__file__).resolve().parents[1] / "data" / "milvus_lite.db")


def _require_offline_env() -> tuple[str, str]:
    """确认 HF_HOME / HF_HUB_OFFLINE 已进入进程环境，否则直接报错退出。

    这两项只能靠 shell 级 export 传入（.env 不含），缺失会导致模型下载或
    联网探测；离线模式下未缓存的模型会直接失败，故显式拦截给出可读原因。
    """
    hf_home = os.environ.get("HF_HOME", "")
    offline = os.environ.get("HF_HUB_OFFLINE", "")
    problems: list[str] = []
    if not hf_home:
        problems.append("HF_HOME 未设置（见 .env.example 的 HF 缓存注释示例）")
    elif not Path(hf_home).exists():
        problems.append(f"HF_HOME 指向的目录不存在：{hf_home}")
    if offline != "1":
        problems.append("HF_HUB_OFFLINE 未设为 1（应 export HF_HUB_OFFLINE=1）")
    if problems:
        raise SystemExit("环境变量校验失败：\n  - " + "\n  - ".join(problems))
    return hf_home, offline


def build_store(uri: str, collection: str, dim: int, reset: bool):
    """构造 MilvusVectorStore；``reset=True`` 时先清空 db 目录再重建。

    **与后端同一初始化路径**：直接复用 ``app.rag.vector_store.MilvusVectorStore``
    的 ``__init__``（建 collection → 建/复用 IP 索引 → load_collection），
    不再自行搭一套建库逻辑，避免脚本与后端在 metric / load / LOCK 处理上分叉。

    pymilvus 3.x 的 Milvus Lite 把 ``<name>.db`` 当作**目录**（data_dir），
    ``reset`` 用 ``shutil.rmtree`` 删除整个目录来清空 —— 不能用
    ``drop_collection``，其内部 "manifest.json.tmp -> manifest.json" 原子改名
    覆盖已有文件会被本机 D 盘拒绝（WinError 183）。
    """
    import shutil

    from app.rag.vector_store import MilvusVectorStore

    db = Path(uri)
    db.parent.mkdir(parents=True, exist_ok=True)

    if reset:
        if db.exists():
            shutil.rmtree(db)
            print(f"[reset] 已删除 db 目录: {db}")

    store = MilvusVectorStore(uri, collection, dim)
    print(
        f"[store] collection={collection} metric={store.metric} dim={dim} uri={uri}"
    )
    return store


def db_size_bytes(uri: str) -> int:
    """返回 Milvus Lite db 的总字节数。

    pymilvus 3.x 的 Milvus Lite 把 ``<name>.db`` 当作**目录**（data_dir），
    实际数据落在其下的 collections/ 与 LOCK 等文件里，故按目录递归统计。
    """
    db = Path(uri)
    if not db.exists():
        return 0
    if db.is_dir():
        return sum(f.stat().st_size for f in db.rglob("*") if f.is_file())
    total = db.stat().st_size
    # 单文件形态时，把同目录下的伴随文件一并计入
    for extra in db.parent.glob(db.name + "*"):
        if extra.is_file() and extra != db:
            total += extra.stat().st_size
    return total


def ingest_statutes_chunked(statutes, embedder, store, chunk_size: int = 64) -> int:
    """分段向量化 + 增量写库（边算边写）。

    ``scripts.ingest_cn.ingest_statutes`` 会先把**全部**条文的向量算完再一次性
    upsert —— 7147 条 × 1024 维 float32 ≈ 29 MB 看似不大，但真正的内存峰值在
    向量化阶段：BGE-M3 前向传播的中间激活（batch × seq × hidden）会把整机内存
    打满，实测报 "DefaultCPUAllocator: not enough memory"。

    这里改为：每 ``chunk_size`` 条算完立即 upsert 并释放，内存峰值只与单段相关，
    同时数据增量落盘（中途失败也只丢最后一段）。
    """
    ids, payloads = statutes_to_rows(statutes)
    # 向量化的文本 = 条文号 + 原文 + 主题，提高召回（与 ingest_cn.ingest_statutes 一致）
    texts = [
        f"{p['law_title']} {p['article_no']} {p['text']} {' '.join(p['topics'])}"
        for p in payloads
    ]

    total = len(ids)
    written = 0
    for start in range(0, total, chunk_size):
        end = min(start + chunk_size, total)
        vectors = embedder.embed(texts[start:end])
        store.upsert(ids[start:end], vectors, payloads[start:end])
        store.flush()
        written = end
        done_pct = end / total * 100
        print(f"[ingest] {end}/{total} ({done_pct:.1f}%)", flush=True)
    return written


def run(
    input_path: Path,
    limit: int | None,
    uri: str,
    collection: str,
    reset: bool,
    chunk_size: int = 64,
) -> dict:
    """执行一次灌库，返回结构化结果（供回报与断言）。"""
    hf_home, offline = _require_offline_env()
    print(f"[env] HF_HOME={hf_home}  HF_HUB_OFFLINE={offline}")

    # ---- 载入法条 ----
    statutes = load_statutes(input_path)
    total_available = len(statutes)
    if limit is not None:
        # limit<=0 明确表示「一条都不处理」；None 才是全量
        statutes = statutes[: max(limit, 0)]
    print(f"[load] {input_path} -> 可用 {total_available} 条，本次处理 {len(statutes)} 条")

    # ---- 强制 BGE-M3（不走 get_embedder，避免降级到 256 维哈希）----
    from app.rag.embedder import BGEM3Embedder

    t0 = time.perf_counter()
    embedder = BGEM3Embedder()
    load_sec = time.perf_counter() - t0
    print(f"[embedder] BGE-M3 dim={embedder.dim}  加载耗时 {load_sec:.1f}s")

    # ---- 建库 / 灌入 ----
    store = build_store(uri, collection, embedder.dim, reset)
    print(f"[store] uri={uri}  collection={collection}  dim={embedder.dim}")

    t1 = time.perf_counter()
    if statutes:
        n = ingest_statutes_chunked(statutes, embedder, store, chunk_size=chunk_size)
    else:
        n = 0
        print("[ingest] limit=0，未写入任何记录")
    elapsed = time.perf_counter() - t1
    print(f"[ingest] 写入 {n} 条，耗时 {elapsed:.1f}s（{elapsed / max(n, 1) * 1000:.0f} ms/条）")

    count = store.count()
    print(f"[count] collection_total={count}")

    if not statutes:
        # 空跑只用于建库/清空校验，跳过检索与 get 回归
        return {
            "collection": collection,
            "uri": uri,
            "dim": embedder.dim,
            "ingested": n,
            "count": count,
            "sample_id": None,
            "get_payload_ok": None,
            "search_hits": 0,
            "search_top_id": None,
            "search_top_dist": None,
            "elapsed_sec": elapsed,
            "ms_per_item": 0.0,
            "db_size_bytes": db_size_bytes(uri),
        }

    # ---- 检索回归：拿一条已入库条文原文，用 query 前缀检索 ----
    ids, payloads = statutes_to_rows(statutes)
    sample_id = ids[0]
    sample_text = payloads[0]["text"][:120]
    qvec = embedder.embed([sample_text], query=True)[0]
    hits = store.search(qvec, top_k=5)
    print(f"[search] query='{sample_text}...' -> {len(hits)} hits")
    for rank, (hid, dist, payload) in enumerate(hits, 1):
        print(f"   #{rank} id={hid} dist={dist:.4f} title={payload.get('law_title')} art={payload.get('article_no')}")

    # ---- get 回归 ----
    fetched = store.get(sample_id)
    payload_ok = bool(fetched) and fetched.get("text") == payloads[0]["text"]
    print(f"[get] id={sample_id} -> payload字段完整={payload_ok}")

    return {
        "collection": collection,
        "uri": uri,
        "dim": embedder.dim,
        "ingested": n,
        "count": count,
        "sample_id": sample_id,
        "get_payload_ok": payload_ok,
        "search_hits": len(hits),
        "search_top_id": hits[0][0] if hits else None,
        "search_top_dist": float(hits[0][1]) if hits else None,
        "elapsed_sec": elapsed,
        "ms_per_item": elapsed / max(n, 1) * 1000,
        "db_size_bytes": db_size_bytes(uri),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="EXCLUSLAWYER BGE-M3 → Milvus Lite 灌库")
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT, help="法条 JSON 文件")
    parser.add_argument("--limit", type=int, default=None, help="只处理前 N 条（默认全量）")
    parser.add_argument("--uri", default=DEFAULT_MILVUS_URI, help="Milvus Lite db 路径")
    parser.add_argument("--collection", default=None, help="collection 名（默认取后端 Settings）")
    parser.add_argument("--reset", action="store_true", help="清空 collection 后重建（破坏性）")
    parser.add_argument(
        "--chunk-size", type=int, default=64,
        help="分段灌库：每段多少条算完立即写库（控制内存峰值）",
    )
    parser.add_argument("--report", type=Path, default=None, help="把结果写入 JSON 文件")
    args = parser.parse_args()

    collection = args.collection or settings.collection_name
    result = run(
        input_path=args.input,
        limit=args.limit,
        uri=args.uri,
        collection=collection,
        reset=args.reset,
        chunk_size=args.chunk_size,
    )
    result["db_size_mb"] = round(result["db_size_bytes"] / 1024 / 1024, 3)
    print("\n[result] " + json.dumps(result, ensure_ascii=False, indent=2))

    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(
            json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        print(f"[report] 已写入 {args.report}")


if __name__ == "__main__":
    main()
