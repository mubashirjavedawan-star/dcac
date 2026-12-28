"""The Claude Code provider is exercised against a stand-in `claude` script (no real Claude usage)."""
import json
import os
import stat
import sys

import pytest

from app import settings_store
from app.services import llm

FAKE = r'''#!{py}
import sys, json
args = sys.argv[1:]
if args == ["--version"]:
    print("9.9.9 (Claude Code)"); sys.exit(0)
prompt = sys.stdin.read()
assert "-p" in args and "--output-format" in args
if "LOGIN" in prompt:
    print(json.dumps({{"is_error": True, "result": "Invalid API key · Please run /login"}})); sys.exit(1)
print(json.dumps({{"type": "result", "is_error": False, "result": "ok:" + str(len(prompt)), "total_cost_usd": 0}}))
'''


@pytest.fixture()
def fake_cli(tmp_path, monkeypatch):
    if os.name == "nt":
        pytest.skip("POSIX stand-in script")
    p = tmp_path / "claude"
    p.write_text(FAKE.format(py=sys.executable))
    p.chmod(p.stat().st_mode | stat.S_IEXEC)
    monkeypatch.setenv("CF_FAKE_LLM", "0")
    old = settings_store.get("llm")
    settings_store.save("llm", {"provider": "claude_code", "claude_code_path": str(p)})
    llm.status(force=True)
    yield p
    settings_store.save("llm", old)
    llm._status_cache["ts"] = 0


def test_cli_success_and_auth_detection(fake_cli):
    st = llm.status(force=True)
    assert st["available"] and st["provider"] == "claude_code" and "9.9.9" in st["detail"]
    r = llm.complete("system", [{"role": "user", "content": "hello"}])
    assert r["provider"] == "claude_code" and r["text"].startswith("ok:")
    with pytest.raises(llm.LLMUnavailable):
        llm.complete("system", [{"role": "user", "content": "LOGIN"}])
    st = llm.status()
    assert not st["available"] and "authentication" in st["detail"].lower()
    assert llm.status(force=True)["available"]      # re-checked after you sign in again


def test_extract_json():
    assert llm.extract_json('text ```json\n{"a": 1}\n``` more') == {"a": 1}
    assert llm.extract_json('[1, 2]') == [1, 2]
    with pytest.raises(ValueError):
        llm.extract_json("no json here")
    json.dumps({})
