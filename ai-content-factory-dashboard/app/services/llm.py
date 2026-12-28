"""Claude access, server-side only. Two providers:

1. claude_code   — your existing, authenticated Claude Code CLI (`claude -p`), run as a subprocess.
2. anthropic_api — the official `anthropic` Python SDK with ANTHROPIC_API_KEY / `ant auth login` (optional).

Nothing here is ever sent to the browser except plain text answers and status. If neither provider works,
callers get LLMUnavailable and the UI shows "Claude unavailable".
A Claude subscription does not automatically include API access; the CLI uses your Claude Code login.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import threading
import time
from typing import Callable

from .. import config, settings_store


class LLMUnavailable(RuntimeError):
    pass


class LLMCancelled(RuntimeError):
    pass


_status_cache: dict = {"ts": 0, "value": None}
_auth_problem: dict = {"msg": None}
_lock = threading.Lock()

WORKDIR = config.DATA_DIR / "claude_workdir"   # empty folder so the CLI never reads project files
WORKDIR.mkdir(parents=True, exist_ok=True)

AUTH_HINTS = ("login", "log in", "authenticate", "authentication", "not logged", "unauthorized", "invalid api key", "oauth")


def _claude_path() -> str | None:
    s = settings_store.get("llm")
    p = (s.get("claude_code_path") or "").strip()
    if p and os.path.exists(p):
        return p
    return shutil.which("claude") or shutil.which("claude.cmd")


def _anthropic_ready() -> tuple[bool, str]:
    try:
        import anthropic  # noqa: F401
    except ImportError:
        return False, "Python package 'anthropic' is not installed (optional)."
    if os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN") or os.environ.get("ANTHROPIC_PROFILE"):
        return True, "Anthropic API credentials found in environment."
    if os.path.isdir(os.path.expanduser("~/.config/anthropic")):
        return True, "Anthropic `ant auth login` profile found."
    return False, "No ANTHROPIC_API_KEY or `ant auth login` profile on this PC."


def status(force: bool = False) -> dict:
    """What would be used right now, and why. Cached for 60 s (runs `claude --version`)."""
    if os.environ.get("CF_FAKE_LLM") == "1":   # test-suite stand-in; never cached, never real Claude
        return {"provider": "fake-test", "available": True, "detail": "Test provider (CF_FAKE_LLM=1)."}
    if force:
        _auth_problem["msg"] = None   # re-check after you sign in again
    with _lock:
        if not force and _status_cache["value"] and time.time() - _status_cache["ts"] < 60:
            return _status_cache["value"]
    pref = settings_store.get("llm").get("provider", "auto")
    cc_path = _claude_path()
    cc = {"installed": bool(cc_path), "path": cc_path, "version": None}
    if cc_path:
        try:
            out = subprocess.run([cc_path, "--version"], capture_output=True, text=True, encoding="utf-8",
                                 errors="replace", timeout=20)
            cc["version"] = (out.stdout or out.stderr).strip()[:80]
        except Exception as e:  # noqa: BLE001
            cc["installed"] = False
            cc["error"] = str(e)
    api_ok, api_detail = _anthropic_ready()
    chosen, available, detail = None, False, ""
    if pref == "none":
        detail = "Claude is turned off in Settings → Claude."
    elif pref in ("auto", "claude_code") and cc["installed"]:
        chosen, available = "claude_code", True
        detail = f"Claude Code CLI {cc['version'] or ''}".strip()
        if _auth_problem["msg"]:
            available = False
            detail = "Claude Code needs authentication: open a terminal, run `claude` and sign in. " + _auth_problem["msg"]
    elif pref in ("auto", "anthropic_api") and api_ok:
        chosen, available, detail = "anthropic_api", True, api_detail
    else:
        detail = ("Claude Code CLI not found on PATH. " if not cc["installed"] else "") + api_detail
    val = {"provider": chosen, "available": available, "detail": detail, "preference": pref,
           "claude_code": cc, "anthropic_api": {"ready": api_ok, "detail": api_detail}}
    with _lock:
        _status_cache.update(ts=time.time(), value=val)
    return val


def extract_json(text: str):
    """Pull the first JSON object/array out of a model reply."""
    m = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    candidates = [m.group(1)] if m else []
    candidates.append(text)
    for cand in candidates:
        for opener, closer in (("{", "}"), ("[", "]")):
            start = cand.find(opener)
            end = cand.rfind(closer)
            if start != -1 and end > start:
                try:
                    return json.loads(cand[start:end + 1])
                except ValueError:
                    continue
    raise ValueError("Claude did not return valid JSON")


def complete(system: str, messages: list[dict], cancel_check: Callable[[], bool] | None = None) -> dict:
    """messages: [{role: user|assistant, content: str}] -> {text, provider, cost_usd}"""
    st = status()
    if not st["available"]:
        raise LLMUnavailable(st["detail"])
    if st["provider"] == "fake-test":
        last = messages[-1]["content"] if messages else ""
        return {"text": _fake_reply(system, last), "provider": "fake-test", "cost_usd": 0}
    if st["provider"] == "claude_code":
        return _claude_code(system, messages, cancel_check)
    return _anthropic_api(system, messages)


def _flatten(system: str, messages: list[dict]) -> str:
    parts = [f"<instructions>\n{system}\n</instructions>\n"]
    if len(messages) > 1:
        parts.append("<conversation_so_far>")
        for m in messages[:-1]:
            parts.append(f"[{m['role']}]: {m['content']}")
        parts.append("</conversation_so_far>\n")
    parts.append(messages[-1]["content"] if messages else "")
    return "\n".join(parts)


def _claude_code(system: str, messages: list[dict], cancel_check) -> dict:
    s = settings_store.get("llm")
    path = _claude_path()
    blocked = ["Bash", "Edit", "Write", "NotebookEdit", "Read", "Glob", "Grep"]
    if not s.get("allow_web_search"):
        blocked += ["WebFetch", "WebSearch"]
    cmd = [path, "-p", "--output-format", "json", "--disallowedTools", ",".join(blocked)]
    if s.get("claude_code_model"):
        cmd += ["--model", s["claude_code_model"]]
    prompt = _flatten(system, messages)
    timeout = int(s.get("timeout_seconds") or 240)
    proc = subprocess.Popen(cmd, cwd=WORKDIR, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace")
    res: dict = {}
    # communicate() in a thread: avoids pipe-buffer deadlocks while we poll for Stop / timeout
    reader = threading.Thread(target=lambda: res.update(zip(("out", "err"), proc.communicate(prompt))), daemon=True)
    reader.start()
    start = time.time()
    while reader.is_alive():
        if cancel_check and cancel_check():
            proc.kill()
            raise LLMCancelled("Stopped by user")
        if time.time() - start > timeout:
            proc.kill()
            raise LLMUnavailable(f"Claude Code did not answer within {timeout}s")
        reader.join(0.3)
    out, err = res.get("out") or "", res.get("err") or ""
    text = out.strip()
    try:
        data = json.loads(text)
    except ValueError:
        data = None
    if data is None or data.get("is_error") or proc.returncode != 0:
        msg = (data or {}).get("result") or err.strip() or text or f"exit code {proc.returncode}"
        if any(h in msg.lower() for h in AUTH_HINTS):
            _auth_problem["msg"] = msg[:200]
            _status_cache["ts"] = 0
        raise LLMUnavailable(f"Claude Code error: {msg[:400]}")
    _auth_problem["msg"] = None
    return {"text": data.get("result", ""), "provider": "claude_code", "cost_usd": data.get("total_cost_usd")}


def _anthropic_api(system: str, messages: list[dict]) -> dict:
    import anthropic

    s = settings_store.get("llm")
    client = anthropic.Anthropic()
    try:
        resp = client.beta.messages.create(
            model=s.get("api_model") or "claude-opus-5-6",
            max_tokens=16000,
            system=system,
            messages=[{"role": m["role"], "content": m["content"]} for m in messages],
            output_config={"effort": s.get("effort") or "medium"},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
    except anthropic.AuthenticationError as e:
        raise LLMUnavailable("Anthropic API key rejected — check ANTHROPIC_API_KEY.") from e
    except anthropic.RateLimitError as e:
        raise LLMUnavailable("Anthropic API rate limited — try again later.") from e
    except anthropic.APIStatusError as e:
        raise LLMUnavailable(f"Anthropic API error {e.status_code}: {e.message}") from e
    except anthropic.APIConnectionError as e:
        raise LLMUnavailable("Cannot reach the Anthropic API (network).") from e
    if resp.stop_reason == "refusal":
        raise LLMUnavailable("Claude declined this request.")
    text = "".join(b.text for b in resp.content if getattr(b, "type", "") == "text")
    return {"text": text, "provider": "anthropic_api", "cost_usd": None}


def _fake_reply(system: str, prompt: str) -> str:
    """Deterministic replies used only by the test-suite (CF_FAKE_LLM=1)."""
    p = prompt.lower()
    if "write the script" in p:
        return json.dumps({"title": "AI test", "hook": "کیا آپ جانتے ہیں؟",
                           "scenes": [{"narration": "پہلا منظر۔ مصنوعی ذہانت تیزی سے بدل رہی ہے۔", "on_screen_text": "AI"},
                                      {"narration": "دوسرا منظر۔ یہ ہماری زندگی بدل دے گی۔", "on_screen_text": "Future"}],
                           "cta": "فالو کریں!", "estimated_seconds": 40})
    if "visual plan" in p:
        return json.dumps({"style": "Real footage", "scenes": [
            {"scene": 1, "duration": 5, "shot": "Robot arm", "search_terms": ["robot arm"], "source": "Pexels", "file": "scene1.mp4"},
            {"scene": 2, "duration": 5, "shot": "City", "search_terms": ["city night"], "source": "Pexels", "file": "scene2.mp4"}]})
    if "publishing metadata" in p:
        return json.dumps({"tiktok": {"caption": "AI", "hashtags": ["#AI"]},
                           "youtube": {"title": "AI", "description": "desc", "tags": ["AI"]},
                           "instagram": {"caption": "AI", "hashtags": ["#AI"]}})
    if "review this urdu" in p:
        return json.dumps({"score": 8, "notes": ["Clear hook", "Good pacing"]})
    if "fact-check" in p or "fact check" in p:
        return json.dumps({"verdict": "approved", "summary": "Core claim supported by source.",
                           "claims": [{"claim": "Test claim", "status": "verified", "source": "https://example.org"}]})
    if "hooks" in p:
        return json.dumps(["Hook one", "Hook two", "Hook three"])
    if "rank" in p:
        return json.dumps([])
    return "Test reply: " + prompt[:80]
