import os
import shutil
import sys
import tempfile
from pathlib import Path

import pytest

TMP = Path(tempfile.mkdtemp(prefix="cf_test_"))
os.environ["CF_DATA_DIR"] = str(TMP)
os.environ["CF_TESTING"] = "1"          # no background threads; tests drive the queue with jobs.run_one()
os.environ["CF_FAKE_LLM"] = "1"         # deterministic Claude stand-in — no real Claude usage in tests
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


@pytest.fixture(autouse=True)
def never_real_claude(monkeypatch):
    """Safety net: tests must never start the real Claude Code CLI or the Anthropic API."""
    from app.services import llm
    real = llm._claude_code

    def guard(system, messages, cancel_check=None):
        path = llm._claude_path() or ""
        if "pytest" not in path and "tmp" not in path:
            raise AssertionError(f"test tried to run real Claude at {path}")
        return real(system, messages, cancel_check)
    monkeypatch.setattr(llm, "_claude_code", guard)
    monkeypatch.setattr(llm, "_anthropic_api", lambda *a, **k: (_ for _ in ()).throw(AssertionError("real API")))


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient
    from app import security
    from app.main import app
    with TestClient(app) as c:
        c.headers.update({"X-CF-Token": security.TOKEN})
        yield c
    shutil.rmtree(TMP, ignore_errors=True)


@pytest.fixture()
def drain():
    from app import jobs

    def _drain(max_jobs=50):
        n = 0
        while n < max_jobs and jobs.run_one():
            n += 1
        return n
    return _drain
