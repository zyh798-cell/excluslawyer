"""向量库抽象：Milvus Lite（本地文件）/ Milvus Standalone / Numpy 兜底。

三者接口一致（upsert / search / count），上层不感知具体后端。
Milvus Lite 就是 pymilvus 的嵌入式模式（URI 指向本地 .db 文件），无需起服务。

**score 口径（本文件的硬约束）**

``search()`` 一律返回「越大越相似」的余弦口径得分（取值约 [-1, 1]），
与 ``NumpyVectorStore`` 完全一致 —— 上层 ``retriever.py`` 的
``SEMANTIC_FLOOR`` 闸门与 ``citations.sort(key=lambda c: -c.score)``
都建立在该假设上，两个后端口径必须统一，否则闸门与排序会整体反向。

向量在写入前已 L2 归一化（``BGEM3Embedder`` 用 ``normalize_embeddings=True``，
``HashingEmbedder`` 手工归一化），故内积 IP == 余弦，Milvus 侧统一用 IP 度量：
其返回值本身就是相似度，出口无需再做 ``1 - distance`` 转换。
（Milvus 的 COSINE 度量返回的是 ``1 - 余弦``，越小越相似，与本文件口径相反。）
"""

import logging
import os
import pickle
from pathlib import Path
from typing import Any, Protocol

import numpy as np

from app.config import settings

logger = logging.getLogger(__name__)

#: Milvus Lite 运行库默认落在 D 盘绝对路径。
#: 不使用仓库内 ``backend/data/`` 下的 db：那份路径虽被 .gitignore 忽略，
#: 但会导致「运行时库」与「灌库脚本写入的库」分叉成两套数据。
#: 与 ``scripts/ingest_milvus_bge.py`` 的 DEFAULT_MILVUS_URI 保持一致。
DEFAULT_MILVUS_URI = "D:/项目/法律咨询顾问/milvus/milvus_lite.db"

#: Milvus 度量：IP（内积）。归一化向量下 IP == 余弦。
METRIC_IP = "IP"
#: Milvus 度量：COSINE。返回 ``1 - 余弦``（越小越相似），仅用于兼容存量库。
METRIC_COSINE = "COSINE"


class VectorStore(Protocol):
    #: 后端类型标识（供 /api/health 暴露降级状态：milvus / numpy）
    backend: str

    def upsert(self, ids: list[str], vectors: list[list[float]], payloads: list[dict]) -> None: ...
    def search(self, vector: list[float], top_k: int) -> list[tuple[str, float, dict]]: ...
    def get(self, id: str) -> dict | None: ...
    def count(self) -> int: ...
    def flush(self) -> None: ...


class NumpyVectorStore:
    """纯 Python 后端：内存余弦检索，落盘 pickle。开发/测试兜底。"""

    #: 后端类型标识
    backend = "numpy"

    def __init__(self, path: str | Path | None = None):
        self.path = Path(path) if path else None
        self.ids: list[str] = []
        self.vectors: np.ndarray | None = None
        self.payloads: dict[str, dict] = {}
        #: 降级原因（由 Milvus 降级而来时非空；/api/health 会暴露）
        self.degraded_reason: str | None = None
        if self.path and self.path.exists():
            self._load()

    def _load(self) -> None:
        with open(self.path, "rb") as f:
            blob = pickle.load(f)
        self.ids = blob["ids"]
        self.vectors = np.asarray(blob["vectors"], dtype=np.float32)
        self.payloads = blob["payloads"]
        logger.info("NumpyVectorStore 加载 %d 条记录", len(self.ids))

    def upsert(self, ids: list[str], vectors: list[list[float]], payloads: list[dict]) -> None:
        new_vecs = np.asarray(vectors, dtype=np.float32)
        # 按 id 去重覆盖
        for i, sid in enumerate(ids):
            if sid in self.payloads and self.vectors is not None:
                pos = self.ids.index(sid)
                self.vectors[pos] = new_vecs[i]
            else:
                self.ids.append(sid)
                self.vectors = (
                    np.vstack([self.vectors, new_vecs[i : i + 1]])
                    if self.vectors is not None
                    else new_vecs[i : i + 1]
                )
            self.payloads[sid] = payloads[i]

    def search(self, vector: list[float], top_k: int) -> list[tuple[str, float, dict]]:
        if self.vectors is None or not self.ids:
            return []
        q = np.asarray(vector, dtype=np.float32)
        q = q / (np.linalg.norm(q) or 1.0)
        mat = self.vectors / (np.linalg.norm(self.vectors, axis=1, keepdims=True) + 1e-9)
        sims = mat @ q
        order = np.argsort(-sims)[:top_k]
        return [(self.ids[i], float(sims[i]), self.payloads[self.ids[i]]) for i in order]

    def get(self, id: str) -> dict | None:
        return self.payloads.get(id)

    def count(self) -> int:
        return len(self.ids)

    def flush(self) -> None:
        if not self.path:
            return
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with open(self.path, "wb") as f:
            pickle.dump({"ids": self.ids, "vectors": self.vectors, "payloads": self.payloads}, f)


class MilvusVectorStore:
    """pymilvus 后端：URI 是本地 .db 文件即 Milvus Lite，是 http://host:19530 即 Standalone。

    pymilvus 3.x 兼容性（本机 3.0.3 实测，与 scripts/ingest_milvus_bge.py 同源）：

    1. ``MilvusClient(uri=...)`` 要求 db 的**父目录**已存在，否则连接阶段直接抛
       ``ConnectionConfigException``（"dir ... not exists"）。
    2. ``create_index`` 的 ``index_params`` 必须是 ``IndexParams`` 实例
       （``validate_param`` 强校验，传 dict 抛 ``ParamError``）；该类只能从
       ``pymilvus.milvus_client.index`` 子模块导入，顶层 ``from pymilvus import
       IndexParams`` 会 ImportError。3.x 的 ``create_index`` 也不接受
       ``field_name`` 位置参数。
    3. 重新打开已有 db 时 collection 处于 ``released`` 状态，search/get 前必须
       显式 ``load_collection``，否则报 "call load() before search/get/query"。
    4. 本机 D 盘对「已存在文件 + O_CREAT」一律返回 PermissionError（C 盘正常），
       而 milvus-lite 的 ``_acquire_lock`` 正是 ``os.open(LOCK, O_CREAT|O_RDWR)``，
       后果是同一 db 路径第二次打开必失败。LOCK 只是锁的载体（锁由 msvcrt.locking
       持有、进程退出即释放），残留 LOCK 属无效文件，打开前移除即可。
    """

    #: 后端类型标识
    backend = "milvus"

    def __init__(self, uri: str, collection: str, dim: int):
        from pymilvus import (  # 延迟导入：无 pymilvus 环境也能跑 Numpy 后端
            DataType,
            FieldSchema,
            CollectionSchema,
            MilvusClient,
        )

        self._prepare_local_db(uri)

        self.client = MilvusClient(uri=uri)
        self.collection = collection
        self.dim = dim
        #: 该 collection 实际使用的度量（新建为 IP；存量库可能是 COSINE）
        self.metric = METRIC_IP

        if not self.client.has_collection(collection):
            fields = [
                FieldSchema(name="id", dtype=DataType.VARCHAR, is_primary=True, max_length=128),
                FieldSchema(name="vector", dtype=DataType.FLOAT_VECTOR, dim=dim),
                FieldSchema(name="payload", dtype=DataType.JSON),
            ]
            self.client.create_collection(
                collection_name=collection, schema=CollectionSchema(fields)
            )
            logger.info("Milvus collection 创建完成: %s", collection)

        # 索引：已存在则沿用其度量（存量库可能是 COSINE），否则按 IP 新建
        self.metric = self._ensure_index()

        # 载入内存：首次建库与重开已有 db 两条路径都要显式 load
        try:
            self.client.load_collection(collection_name=collection)
        except Exception as exc:  # noqa: BLE001 —— 3.x 的 load_collection 参数形态可能变化
            logger.warning("Milvus load_collection 未生效（继续）: %s", exc)

    def _prepare_local_db(self, uri: str) -> None:
        """本地 Milvus Lite 库目录准备：建父目录 + 清理遗留 LOCK。

        仅对本地 db 路径生效；``http://`` 开头的 Standalone URI 跳过。
        """
        if uri.startswith(("http://", "https://")):
            return
        db = Path(uri)
        db.parent.mkdir(parents=True, exist_ok=True)
        lock = db / "LOCK"
        if lock.exists():
            try:
                lock.unlink()
                logger.info("已移除遗留 Milvus LOCK 文件: %s", lock)
            except OSError as exc:
                logger.warning("移除 LOCK 失败（继续尝试打开）: %s", exc)

    def _ensure_index(self) -> str:
        """确保 vector 字段有索引，返回该索引的 metric_type。

        新建索引用 IP（归一化向量下内积 == 余弦）；已存在的索引沿用其原度量，
        避免把存量 COSINE 索引当成 IP 用导致 score 口径反向。
        """
        from pymilvus.milvus_client.index import IndexParams

        try:
            names = self.client.list_indexes(self.collection)
        except Exception as exc:  # noqa: BLE001
            logger.warning("list_indexes 失败（按无索引处理）: %s", exc)
            names = []
        for name in names:
            try:
                info = self.client.describe_index(self.collection, name)
            except Exception as exc:  # noqa: BLE001
                logger.warning("describe_index(%s) 失败: %s", name, exc)
                continue
            metric = str(info.get("metric_type") or METRIC_IP).upper()
            if metric in (METRIC_IP, METRIC_COSINE):
                logger.info(
                    "Milvus 复用已有索引: collection=%s index=%s metric=%s",
                    self.collection, name, metric,
                )
                return metric

        index_params = IndexParams()
        index_params.add_index(
            field_name="vector", index_type="FLAT", metric_type=METRIC_IP, params={}
        )
        self.client.create_index(
            collection_name=self.collection, index_params=index_params
        )
        logger.info("Milvus 索引创建完成: collection=%s metric=%s", self.collection, METRIC_IP)
        return METRIC_IP

    @staticmethod
    def _normalize(vector: list[float]) -> list[float]:
        """L2 归一化：使 IP 内积 ≡ 余弦，与 NumpyVectorStore 的 score 口径完全一致。"""
        arr = np.asarray(vector, dtype=np.float32)
        norm = float(np.linalg.norm(arr))
        if norm == 0.0:
            return arr.tolist()
        return (arr / norm).tolist()

    def upsert(self, ids: list[str], vectors: list[list[float]], payloads: list[dict]) -> None:
        rows = [
            {"id": i, "vector": self._normalize(v), "payload": p}
            for i, v, p in zip(ids, vectors, payloads)
        ]
        self.client.upsert(collection_name=self.collection, data=rows)

    def search(self, vector: list[float], top_k: int) -> list[tuple[str, float, dict]]:
        """返回 ``[(id, score, payload)]``，score 为**越大越相似**的余弦口径。

        - IP 度量：Milvus 返回值即内积，归一化前提下 == 余弦，直接作为 score；
        - COSINE 度量（存量库）：Milvus 返回 ``1 - 余弦``，故取 ``1 - distance``
          换算回余弦口径。

        返回列表按 score 降序（与 NumpyVectorStore 一致）。
        """
        res = self.client.search(
            collection_name=self.collection,
            data=[self._normalize(vector)],
            limit=top_k,
            output_fields=["payload"],
            search_params={"metric_type": self.metric},
        )
        hits = res[0] if res else []
        out: list[tuple[str, float, dict]] = []
        for h in hits:
            dist = float(h["distance"])
            score = dist if self.metric == METRIC_IP else 1.0 - dist
            out.append((h["id"], score, h["entity"]["payload"]))
        out.sort(key=lambda r: -r[1])
        return out

    def get(self, id: str) -> dict | None:
        rows = self.client.get(collection_name=self.collection, ids=[id], output_fields=["payload"])
        if not rows:
            return None
        p = rows[0].get("payload")
        return p if isinstance(p, dict) else dict(p or {})

    def count(self) -> int:
        return int(self.client.get_collection_stats(self.collection)["row_count"])

    def flush(self) -> None:  # Milvus 自带持久化
        return


def resolve_milvus_uri(choice: str) -> str:
    """解析本次要用的 Milvus 地址。

    URI 解析顺序（与 scripts/ingest_milvus_bge.py 的 DEFAULT_MILVUS_URI 对齐）：

    1. 隔离环境变量 ``LEX_MILVUS_URI`` 显式指定 → 直接使用（部署时最灵活）；
       **不能**读 ``MILVUS_URI``：那是 pymilvus 自己的「服务器地址」变量，
       且 Windows 的 os.environ 键名大小写不敏感，.env 里任何 ``milvus_uri=``
       都会被 pymilvus import 期的 load_dotenv() 注入成 MILVUS_URI，
       本地 db 路径随即被当服务器地址解析 → import pymilvus 整体失败。
    2. 否则用 ``Settings.milvus_uri``（其环境变量名同样是 ``LEX_MILVUS_URI``），
       但它在仓库内是相对路径 ``./data/milvus_lite.db``，会落到 ``backend/data/``
       下（既被 .gitignore 忽略，又与灌库脚本写入的 D 盘库分叉）→ 相对路径一律
       改写为 D 盘绝对路径 ``DEFAULT_MILVUS_URI``；
    3. ``vector_store="milvus"`` 且未显式给出 http(s) URI → 连 Standalone
       ``http://localhost:19530``。
    """
    raw = os.environ.get("LEX_MILVUS_URI") or settings.milvus_uri
    if raw.startswith("http://") or raw.startswith("https://"):
        return raw
    if raw.startswith("./") or not Path(raw).is_absolute():
        # 相对路径（含默认值 ./data/milvus_lite.db）→ 对齐到 D 盘绝对路径
        return DEFAULT_MILVUS_URI
    if choice == "milvus":
        return "http://localhost:19530"
    return raw


def get_vector_store(dim: int) -> VectorStore:
    """按配置构造向量库。

    降级策略（**不再静默**）：

    - ``vector_store="milvus"`` / ``"milvus_lite"``（显式指定）→ 初始化失败直接抛，
      不降级：调用方明确要 Milvus，静默换成 Numpy 会让检索质量断崖却毫无提示；
    - ``vector_store="auto"``（默认）→ 允许降级 Numpy，但会

      1. 打 ERROR 级日志（含异常类型与原因），不再是 WARNING 一笔带过；
      2. 在返回的 store 上打 ``degraded_reason``，由 ``/api/health`` 暴露，
         使「降级对调用方可见」。

    无论走哪条分支，返回对象的 ``backend`` 属性都标明实际后端（milvus / numpy）。
    """
    choice = settings.vector_store.lower()
    if choice == "numpy":
        return NumpyVectorStore(settings.data_dir / "numpy_store.pkl")
    if choice in ("auto", "milvus_lite", "milvus"):
        uri = resolve_milvus_uri(choice)
        logger.info("Milvus 向量库: uri=%s collection=%s", uri, settings.collection_name)
        try:
            return MilvusVectorStore(uri, settings.collection_name, dim)
        except Exception as exc:  # noqa: BLE001
            if choice != "auto":
                # 显式指定 Milvus → 不降级，直接抛给调用方（fail-closed）
                logger.error("Milvus 初始化失败（vector_store=%s，已显式指定，不降级）: %s", choice, exc)
                raise
            logger.error(
                "Milvus 初始化失败，已降级为 Numpy 向量库（检索质量显著下降，请检查 Milvus 库地址与依赖）: %s",
                exc,
                exc_info=True,
            )
            store = NumpyVectorStore(settings.data_dir / "numpy_store.pkl")
            store.degraded_reason = f"Milvus 初始化失败，已降级为 Numpy：{exc}"
            return store
    return NumpyVectorStore(settings.data_dir / "numpy_store.pkl")


def payload_to_dict(p: Any) -> dict:
    if isinstance(p, dict):
        return p
    return dict(p or {})
