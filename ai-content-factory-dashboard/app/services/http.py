"""Tiny stdlib HTTP helper (no extra dependency). Respects HTTPS_PROXY env automatically."""
from __future__ import annotations

import json
import urllib.parse
import urllib.request

UA = "AIContentFactory/1.0 (+local dashboard; RSS reader)"


def get(url: str, timeout: float = 20, params: dict | None = None) -> bytes:
    if params:
        url = url + ("&" if "?" in url else "?") + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:  # noqa: S310 (user-configured public URLs)
        return r.read(3_000_000)


def get_json(url: str, timeout: float = 20, params: dict | None = None):
    return json.loads(get(url, timeout, params).decode("utf-8"))
