"""Localhost protection.
- Host header must be 127.0.0.1/localhost (blocks DNS-rebinding attacks).
- Every state-changing request needs the per-run token that is embedded in the dashboard page. Other websites
  open in your browser cannot read that page (same-origin policy), so they cannot forge requests.
- Origin, when sent, must be this dashboard."""
from __future__ import annotations

import secrets

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from . import config

TOKEN = secrets.token_urlsafe(32)
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def allowed_hosts() -> set[str]:
    p = config.PORT
    hosts = {f"127.0.0.1:{p}", f"localhost:{p}"}
    if config.TESTING:
        hosts.add("testserver")
    return hosts


class LocalOnlyMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        host = request.headers.get("host", "")
        if host not in allowed_hosts():
            return JSONResponse({"detail": "Forbidden host"}, status_code=403)
        origin = request.headers.get("origin")
        if origin and origin.split("://", 1)[-1] not in allowed_hosts():
            return JSONResponse({"detail": "Forbidden origin"}, status_code=403)
        if request.method not in SAFE_METHODS and request.url.path.startswith("/api/"):
            if not secrets.compare_digest(request.headers.get("x-cf-token", ""), TOKEN):
                return JSONResponse({"detail": "Missing or invalid dashboard token — reload the page"}, status_code=403)
        resp = await call_next(request)
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["X-Frame-Options"] = "DENY"
        resp.headers["Referrer-Policy"] = "no-referrer"
        resp.headers["Content-Security-Policy"] = ("default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; "
                                                   "style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'")
        return resp
