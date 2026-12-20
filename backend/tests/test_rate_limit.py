"""按客户端 IP 的分层限流测试（P0 加固）。

用只挂 RateLimitMiddleware 的最小 app，聚焦中间件行为本身（分桶、阈值、
Retry-After、XFF 信任链），不依赖检索/LLM 服务。
"""

import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.config import settings
from app.core.rate_limit import RateLimitMiddleware, clear as clear_rate_limit


def _make_client() -> TestClient:
    app = FastAPI()
    app.add_middleware(RateLimitMiddleware)

    @app.post("/api/ask")
    def _ask():
        return {"ok": True}

    @app.get("/api/retrieve")
    def _retrieve():
        return {"ok": True}

    @app.get("/api/health")
    def _health():
        return {"ok": True}

    return TestClient(app)


@pytest.fixture
def limited(monkeypatch):
    """开启限流并把三档阈值都压到 2，便于小样本触发。"""
    monkeypatch.setattr(settings, "rate_limit_enabled", True)
    monkeypatch.setattr(settings, "rate_limit_heavy_per_minute", 2)
    monkeypatch.setattr(settings, "rate_limit_general_per_minute", 2)
    monkeypatch.setattr(settings, "rate_limit_feedback_per_minute", 2)
    clear_rate_limit()
    yield
    clear_rate_limit()


def test_heavy_over_limit_returns_429_and_retry_after(limited):
    client = _make_client()
    for _ in range(2):
        assert client.post("/api/ask").status_code == 200
    r = client.post("/api/ask")
    assert r.status_code == 429
    assert r.json()["detail"], "429 必须有可读 detail"
    assert "Retry-After" in r.headers

    # heavy 桶被限不影响 general 桶
    assert client.get("/api/retrieve").status_code == 200
    # /api/health 豁免，不限
    for _ in range(10):
        assert client.get("/api/health").status_code == 200


def test_general_over_limit(limited):
    client = _make_client()
    for _ in range(2):
        assert client.get("/api/retrieve").status_code == 200
    assert client.get("/api/retrieve").status_code == 429


def test_trusted_proxy_separates_xff(limited, monkeypatch):
    """peer 命中 trusted_proxies → 采信 XFF，不同来源分开计数。"""
    monkeypatch.setattr(settings, "trusted_proxies", ["testclient"])
    client = _make_client()
    for _ in range(2):
        r = client.post("/api/ask", headers={"X-Forwarded-For": "1.1.1.1"})
        assert r.status_code == 200
    # 同一来源第三次被限
    assert client.post("/api/ask", headers={"X-Forwarded-For": "1.1.1.1"}).status_code == 429
    # 另一来源单独计数，不受影响
    assert client.post("/api/ask", headers={"X-Forwarded-For": "2.2.2.2"}).status_code == 200


def test_untrusted_proxy_ignores_xff(limited, monkeypatch):
    """peer 不在 trusted_proxies → 忽略 XFF，伪造来源无法绕过。"""
    monkeypatch.setattr(settings, "trusted_proxies", [])
    client = _make_client()
    for _ in range(2):
        r = client.post("/api/ask", headers={"X-Forwarded-For": "1.1.1.1"})
        assert r.status_code == 200
    # 伪造不同 XFF 仍是同一 peer，第三次应被限
    assert client.post("/api/ask", headers={"X-Forwarded-For": "9.9.9.9"}).status_code == 429


def test_disabled_passes_through(monkeypatch):
    """开关关闭时不限流。"""
    monkeypatch.setattr(settings, "rate_limit_enabled", False)
    monkeypatch.setattr(settings, "rate_limit_heavy_per_minute", 1)
    clear_rate_limit()
    client = _make_client()
    for _ in range(5):
        assert client.post("/api/ask").status_code == 200
