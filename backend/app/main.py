"""FastAPI 入口。

启动时：
1. 初始化 Embedder / VectorStore / Retriever / AskService
2. AUTO_INGEST=true 且向量库为空时，自动灌入种子法条（开箱即用）
"""

import os

# HuggingFace 缓存兜底（必须在任何 huggingface_hub / sentence_transformers import 之前）。
#
# 根因：新开 shell / Docker 若不显式 export，huggingface_hub 会把 BGE-M3 下载到
# C:\\Users\\<user>\\.cache\\huggingface（实测 800M+，C 盘长期吃紧）；而 D 盘
# `D:/项目/法律咨询顾问/hf-cache` 才是完整权威副本（含 bge-m3 + bge-reranker）。
#
# 用 setdefault 而非直接赋值：外部显式设置的 HF_HOME / HF_HUB_OFFLINE 等**始终优先**，
# 这里只提供默认值。D 盘绝对路径是「可覆盖的默认」，不是强制硬编码；
# 换机器 / CI 环境可用 `HF_HOME=/other/path` 直接覆盖。
#
# Docker / 部署期：HF_HOME 由外部环境变量覆盖（docker-compose 的 environment 段
# 或 `docker run -e HF_HOME=/models`），setdefault 不会覆盖已存在的值。
# ⚠️ 首次部署（目标机器缓存尚未拉全）时需临时关闭离线模式：
#    HF_HUB_OFFLINE=0 python -m uvicorn app.main:app ...
# 拉取完成后恢复默认（HF_HUB_OFFLINE=1）即可全程离线运行。
for _hf_key, _hf_value in (
    ("HF_HOME", "D:/项目/法律咨询顾问/hf-cache"),
    ("HF_HUB_OFFLINE", "1"),
    ("HF_ENDPOINT", "https://hf-mirror.com"),
    ("HF_HUB_DISABLE_XET", "1"),
):
    os.environ.setdefault(_hf_key, _hf_value)

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.errors import validation_error_response
from app.api.routes import router
from app.api.trial_routes import router as trial_router
from app.config import settings
from app.core.rate_limit import RateLimitMiddleware
from app.rag.embedder import get_embedder
from app.rag.retriever import Retriever
from app.rag.vector_store import get_vector_store
from app.services.ask_service import AskService

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("excluslawyer")


@asynccontextmanager
async def lifespan(app: FastAPI):
    embedder = get_embedder()
    store = get_vector_store(embedder.dim)
    retriever = Retriever(embedder, store)
    app.state.retriever = retriever
    app.state.ask_service = AskService(retriever)

    # LangGraph 咨询状态机（带 checkpointer：支持人工确认中断恢复）
    from langgraph.checkpoint.memory import MemorySaver

    from app.graph.build import build_graph

    app.state.consult_graph = build_graph(retriever, checkpointer=MemorySaver())

    # LangGraph 模拟法庭状态机（SqliteSaver：跨进程/重启中断恢复）
    from app.graph.trial_build import build_trial_graph, make_trial_checkpointer
    from app.services.trial_session_store import TrialSessionStore

    app.state.trial_graph = build_trial_graph(
        retriever,
        checkpointer=make_trial_checkpointer(settings.data_dir / "trial_checkpoints.sqlite"),
    )
    app.state.trial_sessions = TrialSessionStore(
        settings.data_dir / "trial_sessions",
        ttl_hours=settings.trial_session_ttl_hours,
    )

    if settings.auto_ingest and store.count() == 0:
        logger.info("向量库为空，自动灌入种子法条…")
        from scripts.ingest_cn import ingest_seed

        n = ingest_seed(embedder, store)
        logger.info("种子法条入库完成: %d 条", n)
    else:
        logger.info("向量库现有 %d 条记录", store.count())
    yield


app = FastAPI(
    title="EXCLUSLAWYER API",
    description="多法域法律推理引擎 —— 每条结论必挂现行有效法条原文",
    version="0.1.0",
    lifespan=lifespan,
)

@app.middleware("http")
async def limit_request_body(request: Request, call_next):
    """P0 加固：全局请求体上限（第一道闸门）。

    只看 `Content-Length`：存在且超过 max_request_bytes 才拒（413，JSON detail）；
    缺失或不可解析一律放行 —— chunked 流式请求没有该头，不能误杀。
    注意这只是粗闸门，单接口更细的上限由各自端点负责（如多模态的 10 MB 分块累计）。
    """
    raw = request.headers.get("content-length")
    if raw:
        try:
            length = int(raw)
        except ValueError:
            length = None
        if length is not None and length > settings.max_request_bytes:
            limit_mb = settings.max_request_bytes // (1024 * 1024)
            logger.warning(
                "请求体超限被拒：content-length=%s > %s（%s %s）",
                length, settings.max_request_bytes, request.method, request.url.path,
            )
            return JSONResponse(
                status_code=413,
                content={"detail": f"请求体过大：单次请求上限 {limit_mb} MB"},
            )
    return await call_next(request)


# 顺序：限流/体积闸门加在 CORS **之前**（add_middleware 用 insert(0)，
# 后注册者更靠外 → CORS 成为最外层中间件），保证 413/429 响应同样带
# Access-Control-Allow-Origin。
app.add_middleware(RateLimitMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)
app.include_router(trial_router)

# 统一校验错误包装：原生 RequestValidationError 的 detail 是数组，前端两条解析路径
# （通用 post() / 问卷 submit 专用解析）都读不到字段级消息 → 用户看到空错误。
# 这里换成统一口径，保证任何 422 都有非空可读 detail（详见 app/api/errors.py）。
app.add_exception_handler(RequestValidationError, validation_error_response)


@app.get("/")
def root() -> dict:
    return {
        "name": "EXCLUSLAWYER",
        "docs": "/docs",
        "endpoints": [
            "/api/ask",
            "/api/retrieve",
            "/api/verify",
            "/api/structure-facts",
            "/api/opinion",
            "/api/contract/scan",
            "/api/cases/search",
            "/api/statute/{id}",
            "/api/multimodal/analyze",
            "/api/trial/start",
            "/api/trial/turn",
            "/api/trial/graph/start",
            "/api/trial/graph/step",
            "/api/trial/graph/stream",
            "/api/trial/session/{id}",
            "/api/trial/session/{id}/export.md",
            "/api/trial/session/{id}/export.pdf",
            "/api/kg/query",
            "/api/calculator/calculate",
            "/api/compare",
            "/api/feedback",
            "/api/health",
        ],
    }
