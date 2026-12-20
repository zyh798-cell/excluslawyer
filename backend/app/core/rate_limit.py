# -*- coding: utf-8 -*-
"""按客户端 IP 的分层限流（P0 加固，自写中间件，不新增依赖）。

分桶：
- heavy：/api/ask、/api/opinion、/api/consult/graph、/api/trial/*、
  /api/multimodal/*、/api/contract/*（耗检索/LLM 的重接口）
- feedback：/api/feedback
- general：其余（含 /api/retrieve、/api/kg/stats 等）
- 豁免：/api/health（探活不能被限死）

客户端 IP：默认 `request.client.host`；**仅当**该 peer 命中 `settings.trusted_proxies`
时才采信 `X-Forwarded-For`（取最右一项，即最靠近本机的那一跳），否则整头忽略 ——
否则任何人都能靠伪造 XFF 绕过限流。

⚠️ 计数在进程内存里，**仅对单 worker 有效**；多 worker / 多副本部署需要改用 Redis
（见 docs/deployment.md）。内存表有清理逻辑，不会无限增长。
"""
from __future__ import annotations

import threading
import time

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.config import settings

BUCKET_HEAVY = "heavy"
BUCKET_FEEDBACK = "feedback"
BUCKET_GENERAL = "general"

HEAVY_PREFIXES = (
    "/api/ask",
    "/api/opinion",
    "/api/consult/graph",
    "/api/trial/",
    "/api/multimodal/",
    "/api/contract/",
)
FEEDBACK_PATH = "/api/feedback"
EXEMPT_PREFIX = "/api/health"

WINDOW_SECONDS = 60
_SWEEP_INTERVAL = 1.0
_MAX_TRACKED = 5000

_lock = threading.Lock()
# (bucket, ip, window_index) -> 该窗口内计数
_hits: dict[tuple[str, str, int], int] = {}
_last_sweep = 0.0


def bucket_of(path: str) -> str:
    """返回桶名；空串表示豁免（不限流）。"""
    if path.startswith(EXEMPT_PREFIX):
        return ""
    if path == FEEDBACK_PATH:
        return BUCKET_FEEDBACK
    if path.startswith(HEAVY_PREFIXES):
        return BUCKET_HEAVY
    return BUCKET_GENERAL


def _limit_of(bucket: str) -> int:
    if bucket == BUCKET_HEAVY:
        return settings.rate_limit_heavy_per_minute
    if bucket == BUCKET_FEEDBACK:
        return settings.rate_limit_feedback_per_minute
    return settings.rate_limit_general_per_minute


def client_ip(request: Request) -> str:
    """取客户端 IP（信任链受 trusted_proxies 控制）。"""
    peer = request.client.host if request.client else "unknown"
    if peer in settings.trusted_proxies:
        xff = request.headers.get("x-forwarded-for")
        if xff:
            return xff.split(",")[-1].strip() or peer
    return peer


def clear() -> None:
    """清空计数（测试隔离用）。"""
    global _last_sweep
    with _lock:
        _hits.clear()
        _last_sweep = 0.0


def _sweep(now: float) -> None:
    """清理过期窗口，防止内存无限增长（每秒至多一次）。"""
    global _last_sweep
    if now - _last_sweep < _SWEEP_INTERVAL:
        return
    _last_sweep = now
    stale = [k for k, w in _hits.items() if now - w * WINDOW_SECONDS >= 2 * WINDOW_SECONDS]
    for k in stale:
        _hits.pop(k, None)
    if len(_hits) > _MAX_TRACKED:
        # 极端兜底：按窗口序号淘汰最旧的一半
        for k in sorted(_hits, key=lambda x: x[2])[: len(_hits) // 2]:
            _hits.pop(k, None)


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        if not settings.rate_limit_enabled:
            return await call_next(request)

        bucket = bucket_of(request.url.path)
        if not bucket:
            return await call_next(request)

        limit = _limit_of(bucket)
        now = time.time()
        window = int(now // WINDOW_SECONDS)
        key = (bucket, client_ip(request), window)

        with _lock:
            _sweep(now)
            count = _hits.get(key, 0) + 1
            _hits[key] = count

        if count > limit:
            retry_after = max(1, (window + 1) * WINDOW_SECONDS - int(now))
            return JSONResponse(
                status_code=429,
                content={"detail": "请求过于频繁，请稍后再试"},
                headers={"Retry-After": str(retry_after)},
            )
        return await call_next(request)
