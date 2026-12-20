"""测试全局配置。

- 保证测试离线、确定性、快速：禁用 BGE reranker 的 HuggingFace 网络加载
  （否则每个 Retriever 首次检索都要等 ~30s 超时后回退）。
- 生产默认 reranker="auto" 不受影响（settings 是模块级单例，仅测试进程内改写）。
"""

import sys
from pathlib import Path

import pytest

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from app.config import settings
from app.core.rate_limit import clear as clear_rate_limit

settings.reranker = "none"


@pytest.fixture(autouse=True)
def _disable_rate_limit(monkeypatch):
    """默认关闭限流并清空计数：测试彼此隔离，需要验证限流的用例自行开启。

    限流计数器是模块级全局，不清会在用例间累积导致偶发 429；关闭开关则保证
    既有用例（默认阈值下不会被限）行为完全不变。
    """
    monkeypatch.setattr(settings, "rate_limit_enabled", False)
    clear_rate_limit()
    yield
    clear_rate_limit()

