# -*- coding: utf-8 -*-
"""SSO 自动抽取时段闸门（Terms of Use 13(d)(i)）——离线，不访问网络。

新加坡无夏令时，SGT 即固定 UTC+8；用例用注入的 now_fn 控制时钟，
因此既不依赖真实时间，也不依赖 tzdata。
"""
import sys
from datetime import datetime
from pathlib import Path

import pytest

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from app.data_pipeline.sg_sso import (  # noqa: E402
    SGT,
    SgSsoSource,
    assert_sg_extraction_window,
)


def sgt(hour: int, minute: int = 0) -> datetime:
    """构造指定新加坡时间的 datetime（日期固定，避免跨日影响 hour 判断）。"""
    return datetime(2026, 12, 28, hour, minute, tzinfo=SGT)


class FakeResponse:
    def __init__(self, status_code: int = 200, text: str = "", content: bytes = b""):
        self.status_code = status_code
        self.text = text
        self.content = content


class FakeSession:
    """只记录请求、不触网。"""

    def __init__(self, response: FakeResponse | None = None):
        self.calls: list[str] = []
        self.response = response or FakeResponse(text="<html><body>ok</body></html>")

    def get(self, url: str, **kwargs):  # noqa: D102 - 与 FetchSession.get 同形
        self.calls.append(url)
        return self.response


class TestWindowBoundary:
    """03:00–07:00 半开区间 [03:00, 07:00)。"""

    def test_0259_rejected(self):
        with pytest.raises(RuntimeError) as exc:
            assert_sg_extraction_window(sgt(2, 59))
        msg = str(exc.value)
        assert "03:00–07:00 SGT" in msg
        assert "SSO Terms of Use 13(d)(i)" in msg
        assert "02:59" in msg

    def test_0300_allowed(self):
        assert assert_sg_extraction_window(sgt(3, 0)) is None

    def test_0659_allowed(self):
        assert assert_sg_extraction_window(sgt(6, 59)) is None

    def test_0700_rejected(self):
        with pytest.raises(RuntimeError):
            assert_sg_extraction_window(sgt(7, 0))

    def test_utc_input_is_converted_to_sgt(self):
        """传入带其他时区的时刻，按 SGT 判定：UTC 19:30 = SGT 03:30 → 允许。"""
        from datetime import timedelta, timezone

        utc = timezone(timedelta(hours=0))
        assert assert_sg_extraction_window(datetime(2026, 12, 28, 19, 30, tzinfo=utc)) is None

    def test_default_now_fn_uses_sgt(self):
        """不注入 now_fn 时，默认时钟返回带 SGT 时区的当前时刻。"""
        src = SgSsoSource(session=FakeSession())
        moment = src._now()
        assert moment.tzinfo is not None
        assert moment.utcoffset().total_seconds() == 8 * 3600


class TestFetchActGated:
    def test_outside_window_makes_no_request(self):
        """窗外调用 fetch_act 必须零请求。"""
        ses = FakeSession()
        src = SgSsoSource(session=ses, now_fn=lambda: sgt(1, 15))
        with pytest.raises(RuntimeError):
            src.fetch_act("CONS1963")
        assert ses.calls == []

    def test_inside_window_proceeds(self):
        """窗内正常发起请求（请求数 > 0）。"""
        ses = FakeSession()
        src = SgSsoSource(session=ses, now_fn=lambda: sgt(4, 0))
        main, whole, pdf = src.fetch_act("CONS1963")
        assert ses.calls, "窗内应至少发出一个请求"
        assert "<body" in whole
        assert pdf is None

    def test_retry_loop_rechecks_window(self, monkeypatch):
        """重试期间跨出窗口：第二次请求前必须被拦下。

        now_fn 第一次返回窗内、之后返回窗外 → 只允许发出 1 个请求。
        退避 sleep 打桩，避免用例真的等 15 秒。
        """
        monkeypatch.setattr("app.data_pipeline.sg_sso.time.sleep", lambda _s: None)
        ses = FakeSession(response=FakeResponse(status_code=202, text="awswaf challenge"))
        ticks = iter([sgt(4, 0), sgt(7, 30)])

        src = SgSsoSource(session=ses, now_fn=lambda: next(ticks, sgt(7, 30)))
        with pytest.raises(RuntimeError):
            src._get_with_retry("https://sso.agc.gov.sg/Act/CONS1963", attempts=4)
        assert len(ses.calls) == 1
