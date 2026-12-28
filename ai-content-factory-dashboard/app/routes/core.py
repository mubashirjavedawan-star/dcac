"""Overview, agents, jobs, activity, scheduler, settings, system status."""
from __future__ import annotations

from datetime import date

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from .. import activity, config, db, jobs, scheduler, settings_store
from ..defaults import DEFAULT_SETTINGS
from ..services import analytics, backup, llm, video

router = APIRouter(prefix="/api")


# ------------------------------------------------------------------ agents
def agent_status(a: dict) -> str:
    running = db.one("SELECT id FROM jobs WHERE agent_key=? AND status='running'", (a["key"],))
    if running:
        return "running"
    if not a["enabled"] or a["paused"]:
        return "paused"
    if a.get("last_error"):
        return "error"
    if db.one("SELECT id FROM jobs WHERE agent_key=? AND status='queued'", (a["key"],)):
        return "queued"
    return "idle"


def agents_list() -> list[dict]:
    out = []
    for a in db.query("SELECT * FROM agents ORDER BY rowid"):
        a["status"] = agent_status(a)
        a["stats"] = {s["status"]: s["n"] for s in db.query(
            "SELECT status, COUNT(*) n FROM jobs WHERE agent_key=? GROUP BY status", (a["key"],))}
        out.append(a)
    return out


@router.get("/agents")
def get_agents():
    return {"agents": agents_list(), "worker_alive": jobs.worker_alive(), "current_job": jobs.current_job_id()}


@router.get("/agents/{key}")
def get_agent(key: str):
    a = db.one("SELECT * FROM agents WHERE key=?", (key,))
    if not a:
        raise HTTPException(404, "Agent not found")
    a["status"] = agent_status(a)
    a["jobs"] = db.query("SELECT * FROM jobs WHERE agent_key=? ORDER BY id DESC LIMIT 50", (key,))
    a["messages"] = db.query("SELECT * FROM agent_messages WHERE from_agent=? OR to_agent=? ORDER BY id DESC LIMIT 50",
                             (key, key))
    return a


class AgentUpdate(BaseModel):
    instructions: str | None = None
    description: str | None = None
    config: dict | None = None
    enabled: bool | None = None


@router.put("/agents/{key}")
def update_agent(key: str, body: AgentUpdate):
    data = {k: (int(v) if isinstance(v, bool) else v) for k, v in body.model_dump().items() if v is not None}
    if not data:
        raise HTTPException(400, "Nothing to update")
    data["updated_at"] = db.now()
    if not db.update("agents", "key=?", (key,), data):
        raise HTTPException(404, "Agent not found")
    activity.log("agent_updated", f"Agent {key} settings updated", agent_key=key)
    return get_agent(key)


@router.post("/agents/{key}/{action}")
def agent_action(key: str, action: str):
    a = db.one("SELECT * FROM agents WHERE key=?", (key,))
    if not a:
        raise HTTPException(404, "Agent not found")
    if action == "pause":
        db.update("agents", "key=?", (key,), {"paused": 1})
        activity.log("agent_paused", f"{a['name']} paused — its queued tasks wait", agent_key=key)
    elif action == "resume":
        db.update("agents", "key=?", (key,), {"paused": 0, "enabled": 1})
        activity.log("agent_resumed", f"{a['name']} resumed", agent_key=key)
    elif action == "stop":
        n = 0
        for j in db.query("SELECT id FROM jobs WHERE agent_key=? AND status IN ('queued','running')", (key,)):
            jobs.cancel(j["id"])
            n += 1
        activity.log("agent_stopped", f"{a['name']}: stop requested for {n} task(s)", "warning", agent_key=key)
    elif action == "clear_error":
        db.update("agents", "key=?", (key,), {"last_error": None})
    elif action == "run":
        if key == "research":
            jid = jobs.enqueue("research.run", "research", {"manual": True})
        elif key == "orchestrator":
            jid = jobs.enqueue("orchestrator.start_production", "orchestrator", {})
        else:
            raise HTTPException(400, "This agent runs inside a production. Start or retry a workflow stage instead.")
        return {"job_id": jid}
    else:
        raise HTTPException(400, "Unknown action")
    return get_agent(key)


# ------------------------------------------------------------------ jobs
@router.get("/jobs")
def list_jobs(status: str | None = None, limit: int = 100):
    if status:
        return db.query("SELECT * FROM jobs WHERE status=? ORDER BY id DESC LIMIT ?", (status, limit))
    return db.query("SELECT * FROM jobs ORDER BY id DESC LIMIT ?", (limit,))


@router.post("/jobs/{job_id}/stop")
def stop_job(job_id: int):
    return {"result": jobs.cancel(job_id)}


# ------------------------------------------------------------------ overview
@router.get("/overview")
def overview():
    ags = agents_list()
    count = lambda sql, p=(): db.scalar(sql, p) or 0  # noqa: E731
    month = date.today().replace(day=1).isoformat()
    target_per_day = int(settings_store.get("schedule").get("daily_video_target") or 1)
    days_in_month = (date.today().replace(month=date.today().month % 12 + 1, day=1) if date.today().month < 12
                     else date(date.today().year + 1, 1, 1)) - date.today().replace(day=1)
    produced_month = db.scalar("SELECT COUNT(DISTINCT production_id) FROM stages WHERE stage_key='video_editing' "
                               "AND status='completed' AND completed_at>=?", (month,)) or 0
    published = count("SELECT COUNT(DISTINCT production_id) FROM video_metrics WHERE production_id IS NOT NULL")
    total_prod = count("SELECT COUNT(*) FROM productions WHERE status!='cancelled'")
    stage_done = count("SELECT COUNT(*) FROM stages s JOIN productions p ON p.id=s.production_id "
                       "WHERE p.status!='cancelled' AND s.status='completed'")
    stage_all = count("SELECT COUNT(*) FROM stages s JOIN productions p ON p.id=s.production_id WHERE p.status!='cancelled'")
    t = analytics.totals()
    return {
        "agents": {"total": len(ags), "active": sum(1 for a in ags if a["enabled"] and not a["paused"]),
                   "idle": sum(1 for a in ags if a["status"] == "idle"),
                   "running": sum(1 for a in ags if a["status"] == "running"),
                   "failed": sum(1 for a in ags if a["status"] == "error")},
        "tasks": {"running": count("SELECT COUNT(*) FROM jobs WHERE status='running'"),
                  "queued": count("SELECT COUNT(*) FROM jobs WHERE status='queued'"),
                  "completed": count("SELECT COUNT(*) FROM jobs WHERE status='completed'"),
                  "failed": count("SELECT COUNT(*) FROM jobs WHERE status='failed'")},
        "videos": {"produced": count("SELECT COUNT(DISTINCT production_id) FROM stages WHERE stage_key='video_editing' AND status='completed'"),
                   "published": published,
                   "published_note": "Counted when you link a published video's metrics to a production."},
        "approvals_pending": count("SELECT COUNT(*) FROM approvals WHERE status='pending'"),
        "social": {"views": t["views"], "likes": t["likes"], "comments": t["comments"], "shares": t["shares"],
                   "followers": t["followers"], "has_data": t["has_data"],
                   "platforms": {p: {"status": v["status"]["api"], "has_data": v["status"]["has_data"],
                                     "followers": v["followers"], "views": v["views"]} for p, v in t["platforms"].items()}},
        "monthly": {"produced": produced_month, "target": target_per_day * days_in_month.days},
        "business": {"productions": total_prod, "stages_completed": stage_done, "stages_total": stage_all,
                     "completed_productions": count("SELECT COUNT(*) FROM productions WHERE status='completed'")},
        "active_productions": db.query("SELECT id, title, status, current_stage, updated_at FROM productions "
                                       "WHERE status IN ('active','blocked') ORDER BY updated_at DESC LIMIT 6"),
        "recent_activity": db.query("SELECT * FROM activity ORDER BY id DESC LIMIT 12"),
        "llm": llm.status(), "video_tools": video.tools(), "scheduler": scheduler.status(),
    }


# ------------------------------------------------------------------ activity
@router.get("/activity")
def get_activity(type: str | None = None, level: str | None = None, agent: str | None = None,
                 q: str | None = None, limit: int = 200):
    sql, p = "SELECT * FROM activity WHERE 1=1", []
    for col, val in (("type", type), ("level", level), ("agent_key", agent)):
        if val:
            sql += f" AND {col}=?"
            p.append(val)
    if q:
        sql += " AND message LIKE ?"
        p.append(f"%{q}%")
    sql += " ORDER BY id DESC LIMIT ?"
    p.append(min(limit, 1000))
    return {"items": db.query(sql, p), "types": [r["type"] for r in db.query("SELECT DISTINCT type FROM activity ORDER BY type")]}


# ------------------------------------------------------------------ scheduler
@router.get("/scheduler")
def get_scheduler():
    return {**scheduler.status(), "queue": db.query("SELECT * FROM jobs WHERE status IN ('queued','running') ORDER BY id"),
            "recent_scheduled": db.query("SELECT * FROM jobs WHERE schedule_key IS NOT NULL ORDER BY id DESC LIMIT 20")}


@router.post("/scheduler/{action}")
def scheduler_action(action: str):
    s = settings_store.get("schedule")
    if action == "pause":
        s["automation_enabled"] = False
    elif action == "resume":
        s["automation_enabled"] = True
    elif action == "run_research":
        return {"job_id": jobs.enqueue("research.run", "research", {"manual": True})}
    elif action == "run_production":
        return {"job_id": jobs.enqueue("orchestrator.start_production", "orchestrator", {"reuse_today_research": True})}
    elif action == "stop_all":
        n = 0
        for j in db.query("SELECT id FROM jobs WHERE status IN ('queued','running')"):
            jobs.cancel(j["id"])
            n += 1
        activity.log("jobs_stopped", f"Stop requested for {n} job(s)", "warning")
        return {"stopped": n}
    else:
        raise HTTPException(400, "Unknown action")
    settings_store.save("schedule", s)
    activity.log("schedule_changed", f"Automation {'resumed' if s['automation_enabled'] else 'paused'}")
    return scheduler.status()


# ------------------------------------------------------------------ settings + system
@router.get("/settings")
def get_settings():
    return {"settings": settings_store.masked_all(), "sections": list(DEFAULT_SETTINGS)}


@router.put("/settings/{section}")
def put_settings(section: str, body: dict):
    try:
        settings_store.save(section, body)
    except KeyError:
        raise HTTPException(404, "Unknown settings section") from None
    activity.log("settings_changed", f"Settings saved: {section}")
    if section == "llm":
        llm.status(force=True)
    return {"settings": settings_store.masked_all()}


@router.get("/system")
def system():
    return {"llm": llm.status(force=True), "video_tools": video.tools(), "data_dir": str(config.DATA_DIR),
            "db": str(config.DB_PATH), "productions_dir": str(config.PRODUCTIONS_DIR),
            "worker_alive": jobs.worker_alive(), "scheduler": scheduler.status(), "backups": backup.list_backups()}


@router.post("/system/backup")
def do_backup():
    path = backup.make_backup("manual")
    activity.log("backup_created", f"Backup created: {path}")
    return {"path": path, "backups": backup.list_backups()}
