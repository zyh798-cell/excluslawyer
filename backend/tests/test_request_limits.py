# -*- coding: utf-8 -*-
"""P0 加固：上传与请求体大小上限。

覆盖：
- 多模态接口只收位图（415），分块累计体积不超 max_upload_bytes（413）
- 全局请求体闸门：Content-Length 超 max_request_bytes → 413；无该头不误杀
- 被拒请求不产生任何落盘记录
"""
import sys
from pathlib import Path

from fastapi.testclient import TestClient

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from app.config import settings
from app.models.schemas import Statute
from app.rag.embedder import HashingEmbedder
from app.rag.retriever import Retriever
from app.rag.vector_store import NumpyVectorStore
from scripts.ingest_cn import ingest_statutes

# 1×1 透明 PNG（70 字节），仅用于验证「合法图片未被误杀」
PNG_1PX = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\rIDATx\x9cc\x00\x01"
    b"\x00\x00\x05\x00\x01\x0d\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
)


def _make_client() -> TestClient:
    """手动注入 retriever，跳过 lifespan（与 test_api.py 同法）。"""
    from app.main import app

    emb = HashingEmbedder(dim=128)
    store = NumpyVectorStore(path=None)
    ingest_statutes(
        [
            Statute(
                id="CN-LIMIT-1",
                law_title="中华人民共和国民法典",
                article_no="第五百七十七条",
                text="当事人一方不履行合同义务或者履行合同义务不符合约定的，应当承担违约责任。",
                topics=["合同", "违约责任"],
                status="effective",
            )
        ],
        emb,
        store,
    )
    retriever = Retriever(emb, store)
    app.state.retriever = retriever
    return TestClient(app)


def test_upload_over_limit_returns_413(monkeypatch, tmp_path):
    """把上限压到 64 字节后上传 70 字节 PNG → 413，且不留任何落盘记录。"""
    monkeypatch.setattr(settings, "max_upload_bytes", 64)
    monkeypatch.setattr(settings, "data_dir", tmp_path)
    client = _make_client()

    resp = client.post(
        "/api/multimodal/analyze",
        files={"file": ("big.png", PNG_1PX, "image/png")},
    )

    assert resp.status_code == 413, resp.text
    assert isinstance(resp.json()["detail"], str)
    assert list(tmp_path.rglob("*")) == [], "被拒请求不得产生落盘记录"


def test_upload_under_limit_not_413(monkeypatch, tmp_path):
    """合法 image/png 且未超上限 → 不得返回 413（应进入 OCR 流程）。"""
    monkeypatch.setattr(settings, "max_upload_bytes", 10 * 1024 * 1024)
    monkeypatch.setattr(settings, "data_dir", tmp_path)
    client = _make_client()

    resp = client.post(
        "/api/multimodal/analyze",
        files={"file": ("ok.png", PNG_1PX, "image/png")},
    )

    assert resp.status_code != 413, resp.text
    assert resp.status_code == 200, resp.text


def test_upload_wrong_type_returns_415(monkeypatch, tmp_path):
    """text/plain 不是允许的图片类型 → 415，且不落盘。"""
    monkeypatch.setattr(settings, "data_dir", tmp_path)
    client = _make_client()

    resp = client.post(
        "/api/multimodal/analyze",
        files={"file": ("note.txt", b"hello world", "text/plain")},
    )

    assert resp.status_code == 415, resp.text
    assert "不支持的文件类型" in resp.json()["detail"]
    assert list(tmp_path.rglob("*")) == [], "被拒请求不得产生落盘记录"


def test_request_body_over_limit_returns_413(monkeypatch, tmp_path):
    """Content-Length 超过 max_request_bytes → 中间件 413，JSON detail 可读。"""
    monkeypatch.setattr(settings, "max_request_bytes", 64)
    monkeypatch.setattr(settings, "data_dir", tmp_path)
    client = _make_client()

    resp = client.post("/api/ask", json={"question": "问" * 500})

    assert resp.status_code == 413, resp.text
    assert isinstance(resp.json()["detail"], str)
    assert "请求体过大" in resp.json()["detail"]
    assert list(tmp_path.rglob("*")) == [], "被拒请求不得产生落盘记录"


def test_request_without_content_length_not_rejected(monkeypatch, tmp_path):
    """无 Content-Length 的请求（GET）不得被体积闸门误杀。"""
    monkeypatch.setattr(settings, "max_request_bytes", 1)
    monkeypatch.setattr(settings, "data_dir", tmp_path)
    client = _make_client()

    resp = client.get("/api/health")

    assert resp.status_code == 200, resp.text
