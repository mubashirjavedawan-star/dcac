"""Startup wiring: DB schema, seed agents/platforms, register job handlers, start worker + scheduler."""
from __future__ import annotations

from . import activity, config, db, jobs, scheduler
from .agents import orchestrator, workers
from .defaults import AGENTS, PLATFORMS
from .services import backup


def seed():
    db.init_db()
    for a in AGENTS:
        if not db.one("SELECT key FROM agents WHERE key=?", (a["key"],)):
            db.insert("agents", {**a, "config": {}, "enabled": 1, "paused": 0, "updated_at": db.now()})
    for p in PLATFORMS:
        db.execute("INSERT OR IGNORE INTO platforms(platform, connected) VALUES(?, 0)", (p,))


def _start_production(ctx):
    pid = orchestrator.create_production(reuse_today_research=bool(ctx.input.get("reuse_today_research")))
    return {"production_id": pid}


def _backup(ctx):
    return {"path": backup.make_backup(ctx.input.get("label", "manual"))}


_wired = {"done": False}


def wire():
    if _wired["done"]:
        return
    workers.register_all()
    jobs.register("orchestrator.start_production", _start_production)
    jobs.register("system.backup", _backup)
    orchestrator.setup()
    _wired["done"] = True


def startup(start_threads: bool = True):
    seed()
    wire()
    jobs.recover_interrupted()
    if start_threads and not config.TESTING:
        jobs.start()
        scheduler.start()
        activity.log("app_started", "Dashboard started on http://127.0.0.1:%d" % config.PORT)


def shutdown():
    jobs.stop()
    scheduler.stop()
