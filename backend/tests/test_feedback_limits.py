"""反馈接口上限与落盘轮转测试（P0 加固）。

feedback 端点不依赖检索/LLM 状态，直接用 TestClient(app) 即可。
"""

import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

import pytest
from fastapi.testclient import TestClient

from app.config import settings


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "data_dir", tmp_path)
    from app.main import app

    return TestClient(app)


def _payload(**over):
    base = {"question": "测试问题", "answer": "测试回答", "verdict": "useful", "note": ""}
    base.update(over)
    return base


def test_response_hides_server_path(client, tmp_path):
    resp = client.post("/api/feedback", json=_payload())
    assert resp.status_code == 200
    assert resp.json() == {"ok": True}
    assert "saved_to" not in resp.json()
    assert str(tmp_path) not in resp.text


def test_overlong_fields_rejected_and_not_written(client, tmp_path):
    """字段超 max_length → 422，且不落盘。"""
    resp = client.post("/api/feedback", json=_payload(question="问" * 4001))
    assert resp.status_code == 422
    assert not (tmp_path / "feedback.jsonl").exists()

    resp = client.post("/api/feedback", json=_payload(note="备" * 1001))
    assert resp.status_code == 422
    assert not (tmp_path / "feedback.jsonl").exists()


def test_serialized_size_over_limit_returns_413(client, tmp_path, monkeypatch):
    """字段合规但整条序列化后超 feedback_max_bytes → 413，不落盘。"""
    monkeypatch.setattr(settings, "feedback_max_bytes", 16)
    resp = client.post("/api/feedback", json=_payload())
    assert resp.status_code == 413
    assert "反馈内容过大" in resp.json()["detail"]
    assert not (tmp_path / "feedback.jsonl").exists()


def test_file_rotation(client, tmp_path, monkeypatch):
    """文件超上限即轮转：当前文件只留最新一条，旧内容进 .1。"""
    monkeypatch.setattr(settings, "feedback_max_file_bytes", 1)
    for i in range(2):
        resp = client.post("/api/feedback", json=_payload(question=f"问题{i}"))
        assert resp.status_code == 200

    current = (tmp_path / "feedback.jsonl").read_text(encoding="utf-8").strip().splitlines()
    assert len(current) == 1
    assert "问题1" in current[0]

    backup = (tmp_path / "feedback.jsonl.1").read_text(encoding="utf-8").strip().splitlines()
    assert len(backup) == 1
    assert "问题0" in backup[0]


def test_rotation_keeps_three_backups(client, tmp_path, monkeypatch):
    """连写多次后只保留 .1/.2/.3 三个备份，不产生 .4。"""
    monkeypatch.setattr(settings, "feedback_max_file_bytes", 1)
    for i in range(5):
        resp = client.post("/api/feedback", json=_payload(question=f"问题{i}"))
        assert resp.status_code == 200

    assert (tmp_path / "feedback.jsonl").exists()
    for suffix in (".1", ".2", ".3"):
        assert (tmp_path / ("feedback.jsonl" + suffix)).exists(), f"缺少备份 {suffix}"
    assert not (tmp_path / "feedback.jsonl.4").exists(), "备份不应超过 3 个"
