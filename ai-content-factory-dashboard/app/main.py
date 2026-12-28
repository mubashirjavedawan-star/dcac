"""FastAPI app. Run with:  python run.py   (binds to 127.0.0.1:8000 only)."""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles

from . import __version__, config, registry, security
from .routes import business, core, production


@asynccontextmanager
async def lifespan(app: FastAPI):
    registry.startup()
    yield
    registry.shutdown()


app = FastAPI(title="AI Content Factory", version=__version__, lifespan=lifespan,
              docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(security.LocalOnlyMiddleware)
app.include_router(core.router)
app.include_router(production.router)
app.include_router(business.router)
app.mount("/static", StaticFiles(directory=config.STATIC_DIR), name="static")


@app.get("/", response_class=HTMLResponse)
def index():
    html = (config.STATIC_DIR / "index.html").read_text("utf-8")
    return HTMLResponse(html.replace("__CF_TOKEN__", security.TOKEN),
                        headers={"Cache-Control": "no-store"})


@app.get("/api/health")
def health():
    return {"ok": True, "version": __version__}
