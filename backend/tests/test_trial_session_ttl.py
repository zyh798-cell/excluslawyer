"""会话 ID 熵值与快照过期清理测试（P0 加固）。

覆盖：
- 会话 ID 去前缀后为 ≥32 位 hex（uuid4 全熵，非 12 位截断）
- TrialSessionStore 按 mtime + TTL 过期即删（load/exists/list_ids 三处一致）
- HTTP 层：快照过期后 GET /api/trial/session/{id} 返回 404 且文件被清理
"""

import os
import re
import sys
import time
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.services.trial_session_store import TrialSessionStore
from test_trial_graph import BASE_START, _make_client

_HEX = re.compile(r"^[0-9a-f]+$")


def test_graph_session_id_is_high_entropy(tmp_path):
    client = _make_client(tmp_path)
    resp = client.post("/api/trial/graph/start", json=BASE_START)
    assert resp.status_code == 200, resp.text
    session_id = resp.json()["session_id"]
    bare = session_id.split("-", 1)[1]
    assert len(bare) >= 32, f"会话 ID 熵值不足：{session_id}"
    assert _HEX.match(bare), f"会话 ID 应为纯 hex：{session_id}"


def test_trial_service_session_id_is_high_entropy(tmp_path):
    client = _make_client(tmp_path)
    resp = client.post("/api/trial/start", json=BASE_START)
    assert resp.status_code == 200, resp.text
    sid = resp.json()["id"]
    assert len(sid) >= 32, f"会话 ID 熵值不足：{sid}"
    assert _HEX.match(sid), f"会话 ID 应为纯 hex：{sid}"


def test_store_expires_and_cleans_up(tmp_path):
    root = tmp_path / "trial_sessions"
    store = TrialSessionStore(root, ttl_hours=1)
    store.save({"session_id": "t-expire", "round": 1})
    path = root / "t-expire.json"
    assert path.exists()
    assert store.load("t-expire") is not None

    old = time.time() - 2 * 3600  # 2 小时前，超过 1 小时 TTL
    os.utime(path, (old, old))

    assert store.load("t-expire") is None
    assert not path.exists(), "过期文件应被删除"
    assert store.exists("t-expire") is False
    assert store.list_ids() == []


def test_store_ttl_zero_keeps_forever(tmp_path):
    store = TrialSessionStore(tmp_path / "trial_sessions", ttl_hours=0)
    store.save({"session_id": "t-keep", "round": 1})
    path = tmp_path / "trial_sessions" / "t-keep.json"
    old = time.time() - 30 * 24 * 3600
    os.utime(path, (old, old))
    assert store.load("t-keep") is not None, "ttl=0 应视为不过期"


def test_http_session_expired_returns_404(tmp_path):
    client = _make_client(tmp_path)
    resp = client.post("/api/trial/graph/start", json=BASE_START)
    assert resp.status_code == 200, resp.text
    session_id = resp.json()["session_id"]
    path = tmp_path / "trial_sessions" / f"{session_id}.json"
    assert path.exists()

    old = time.time() - 8 * 24 * 3600  # 8 天前，超过默认 168 小时
    os.utime(path, (old, old))

    got = client.get(f"/api/trial/session/{session_id}")
    assert got.status_code == 404
    assert not path.exists(), "过期快照应在读取时被清理"


def test_step_on_expired_session_returns_404(tmp_path):
    """过期会话不得经 /graph/step 恢复（否则 checkpointer 会重建快照）。"""
    client = _make_client(tmp_path)
    resp = client.post("/api/trial/graph/start", json=BASE_START)
    assert resp.status_code == 200, resp.text
    session_id = resp.json()["session_id"]
    path = tmp_path / "trial_sessions" / f"{session_id}.json"

    old = time.time() - 8 * 24 * 3600
    os.utime(path, (old, old))

    step = client.post(
        "/api/trial/graph/step",
        json={"session_id": session_id, "statement": "我方第1轮意见"},
    )
    assert step.status_code == 404
    assert "不存在或已过期" in step.json()["detail"]
    assert not path.exists(), "过期快照应被清理，不得重建"


def test_stream_step_on_expired_session_returns_404(tmp_path):
    """过期会话不得经 /graph/stream 的 step 分支恢复。"""
    client = _make_client(tmp_path)
    resp = client.post("/api/trial/graph/start", json=BASE_START)
    assert resp.status_code == 200, resp.text
    session_id = resp.json()["session_id"]
    path = tmp_path / "trial_sessions" / f"{session_id}.json"

    old = time.time() - 8 * 24 * 3600
    os.utime(path, (old, old))

    stream = client.post(
        "/api/trial/graph/stream",
        json={"session_id": session_id, "statement": "我方第1轮意见"},
    )
    assert stream.status_code == 404
    assert "不存在或已过期" in stream.json()["detail"]
    assert not path.exists()
