"""Productions / workflow board, assets, approvals, research, ideas."""
from __future__ import annotations

import re
from datetime import date

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from .. import activity, db, jobs
from ..agents import orchestrator
from ..services import ideas as ideas_svc
from ..services import llm, research, video

router = APIRouter(prefix="/api")

ALLOWED_ASSET = re.compile(r"^(scene\d{2}|voiceover|music|sfx_transition)\.(mp4|mov|m4v|webm|mkv|jpg|jpeg|png|webp|mp3|wav|m4a|aac|ogg)$")


# ------------------------------------------------------------------ productions
@router.get("/productions")
def list_productions(status: str | None = None):
    sql = "SELECT * FROM productions" + (" WHERE status=?" if status else "") + " ORDER BY id DESC"
    prods = db.query(sql, (status,) if status else ())
    for p in prods:
        p["stages"] = [{k: s[k] for k in ("id", "stage_key", "name", "status", "kind", "agent_key")}
                       for s in orchestrator.stages_of(p["id"])]
    return prods


class NewProduction(BaseModel):
    research_item_id: int | None = None
    idea_id: int | None = None
    title: str | None = None


@router.post("/productions")
def new_production(body: NewProduction):
    topic, idea_id = None, None
    if body.research_item_id:
        it = db.one("SELECT * FROM research_items WHERE id=?", (body.research_item_id,))
        if not it:
            raise HTTPException(404, "Research item not found")
        topic = {**it, "research_item_id": it["id"]}
    elif body.idea_id:
        idea = db.one("SELECT * FROM ideas WHERE id=?", (body.idea_id,))
        if not idea:
            raise HTTPException(404, "Idea not found")
        idea_id = idea["id"]
        topic = {"title": idea["title"], "summary": idea.get("notes"), "url": idea.get("source_url"),
                 "category": idea.get("category"), "hooks": idea.get("hooks")}
        db.update("ideas", "id=?", (idea_id,), {"status": "in_production"})
    pid = orchestrator.create_production(title=body.title, topic=topic, idea_id=idea_id)
    return get_production(pid)


@router.get("/productions/{pid}")
def get_production(pid: int):
    p = db.one("SELECT * FROM productions WHERE id=?", (pid,))
    if not p:
        raise HTTPException(404, "Production not found")
    p["stages"] = orchestrator.stages_of(pid)
    p["approvals"] = db.query("SELECT * FROM approvals WHERE production_id=? ORDER BY id DESC", (pid,))
    p["jobs"] = db.query("SELECT id, type, agent_key, status, error, created_at, started_at, finished_at FROM jobs "
                         "WHERE production_id=? ORDER BY id DESC", (pid,))
    folder = video.assets_dir(pid)
    p["assets"] = sorted([{"name": f.name, "size": f.stat().st_size} for f in folder.iterdir() if f.is_file()],
                         key=lambda x: x["name"])
    p["assets_folder"] = str(folder)
    render = video.production_dir(pid) / "render" / "final.mp4"
    p["video_url"] = f"/api/productions/{pid}/video" if render.exists() else None
    return p


@router.post("/productions/{pid}/action/{action}")
def production_action(pid: int, action: str):
    if action == "cancel":
        orchestrator.cancel_production(pid)
    elif action == "back_to_topic":
        orchestrator.back_to_topic_selection(pid)
    else:
        raise HTTPException(400, "Unknown action")
    return get_production(pid)


@router.post("/stages/{stage_id}/retry")
def retry(stage_id: int):
    try:
        orchestrator.retry_stage(stage_id)
    except ValueError as e:
        raise HTTPException(400, str(e)) from None
    st = db.one("SELECT production_id FROM stages WHERE id=?", (stage_id,))
    return get_production(st["production_id"])


@router.post("/productions/{pid}/assets")
async def upload_asset(pid: int, file: UploadFile = File(...)):
    if not db.one("SELECT id FROM productions WHERE id=?", (pid,)):
        raise HTTPException(404, "Production not found")
    name = (file.filename or "").lower().strip()
    if not ALLOWED_ASSET.match(name):
        raise HTTPException(400, "Name files scene01.mp4 … scene12.mp4 (or .mov/.jpg/.png), voiceover.mp3/.wav, "
                                 "music.mp3 or sfx_transition.mp3")
    dest = video.assets_dir(pid) / name
    stem = dest.stem
    for old in video.assets_dir(pid).glob(f"{stem}.*"):
        if old.name != "voiceover_text.txt" and old.suffix != ".txt":
            old.unlink()
    size = 0
    with dest.open("wb") as fh:
        while chunk := await file.read(1024 * 1024):
            size += len(chunk)
            if size > 2 * 1024 ** 3:
                fh.close()
                dest.unlink(missing_ok=True)
                raise HTTPException(413, "File larger than 2 GB")
            fh.write(chunk)
    activity.log("asset_uploaded", f"Asset {name} uploaded to production #{pid}", production_id=pid)
    return get_production(pid)


class Licence(BaseModel):
    text: str


@router.post("/productions/{pid}/music-licence")
def music_licence(pid: int, body: Licence):
    (video.assets_dir(pid) / "music_licence.txt").write_text(body.text, "utf-8")
    return get_production(pid)


@router.get("/productions/{pid}/video")
def get_video(pid: int):
    f = video.production_dir(pid) / "render" / "final.mp4"
    if not f.exists():
        raise HTTPException(404, "No rendered video yet")
    return FileResponse(f, media_type="video/mp4", filename=f"production_{pid}.mp4")


# ------------------------------------------------------------------ approvals
@router.get("/approvals")
def list_approvals(status: str | None = "pending"):
    if status == "all":
        return db.query("SELECT a.*, p.title production_title FROM approvals a LEFT JOIN productions p ON p.id=a.production_id "
                        "ORDER BY a.id DESC LIMIT 200")
    return db.query("SELECT a.*, p.title production_title FROM approvals a LEFT JOIN productions p ON p.id=a.production_id "
                    "WHERE a.status=? ORDER BY a.id DESC", (status,))


class Decision(BaseModel):
    decision: str
    note: str | None = None
    selection: int | None = None


@router.post("/approvals/{aid}")
def decide(aid: int, body: Decision):
    try:
        return orchestrator.decide(aid, body.decision, body.note, body.selection)
    except ValueError as e:
        raise HTTPException(400, str(e)) from None


# ------------------------------------------------------------------ research
@router.get("/research")
def research_overview():
    runs = db.query("SELECT * FROM research_runs ORDER BY id DESC LIMIT 20")
    latest = runs[0] if runs else None
    return {"modules": research.MODULES, "runs": runs,
            "top": db.query("SELECT * FROM research_items WHERE run_id=? AND top_pick=1 ORDER BY total_score DESC",
                            (latest["id"],)) if latest else [],
            "manual_pending": db.query("SELECT * FROM research_items WHERE manual=1 AND run_id IS NULL ORDER BY id DESC"),
            "running": db.query("SELECT * FROM jobs WHERE type='research.run' AND status IN ('queued','running')")}


@router.get("/research/items")
def research_items(module: str | None = None, run_id: int | None = None, limit: int = 100):
    sql, p = "SELECT * FROM research_items WHERE 1=1", []
    if module:
        sql += " AND module=?"
        p.append(module)
    if run_id:
        sql += " AND run_id=?"
        p.append(run_id)
    sql += " ORDER BY id DESC LIMIT ?"
    p.append(limit)
    return db.query(sql, p)


class ResearchRun(BaseModel):
    module: str | None = None


@router.post("/research/run")
def run_research(body: ResearchRun):
    if body.module and body.module not in research.MODULES:
        raise HTTPException(400, "Unknown module")
    return {"job_id": jobs.enqueue("research.run", "research", {"module": body.module, "manual": True})}


class ManualItem(BaseModel):
    module: str
    title: str
    url: str | None = None
    notes: str | None = None


@router.post("/research/manual")
def add_manual(body: ManualItem):
    if body.module not in research.MODULES:
        raise HTTPException(400, "Unknown module")
    iid = db.insert("research_items", {"module": body.module, "title": body.title, "url": body.url,
                                       "source": "manual", "summary": body.notes, "manual": 1, "created_at": db.now()})
    activity.log("research_note", f"Manual {body.module} link added: {body.title}")
    return db.one("SELECT * FROM research_items WHERE id=?", (iid,))


@router.delete("/research/manual/{iid}")
def del_manual(iid: int):
    db.execute("DELETE FROM research_items WHERE id=? AND manual=1 AND run_id IS NULL", (iid,))
    return {"ok": True}


@router.post("/research/items/{iid}/to-idea")
def item_to_idea(iid: int):
    it = db.one("SELECT * FROM research_items WHERE id=?", (iid,))
    if not it:
        raise HTTPException(404, "Not found")
    idea = db.insert("ideas", {"title": it["title"], "notes": it.get("explanation") or it.get("summary"),
                               "source_url": it.get("url"), "research_item_id": iid, "score": it.get("total_score"),
                               "status": "new", "created_at": db.now()})
    return db.one("SELECT * FROM ideas WHERE id=?", (idea,))


# ------------------------------------------------------------------ ideas
@router.get("/ideas")
def list_ideas(status: str | None = None):
    sql = "SELECT * FROM ideas" + (" WHERE status=?" if status else "") + " ORDER BY COALESCE(score,0) DESC, id DESC"
    return {"ideas": db.query(sql, (status,) if status else ()), "gaps": ideas_svc.gaps(),
            "performance": ideas_svc.performance()}


class IdeaIn(BaseModel):
    title: str
    category: str | None = None
    notes: str | None = None
    source_url: str | None = None
    score: float | None = None
    status: str | None = None
    planned_date: str | None = None
    hooks: list[str] | None = None


@router.post("/ideas")
def add_idea(body: IdeaIn):
    d = body.model_dump()
    d["hooks"] = d.get("hooks") or []
    d["status"] = d.get("status") or "new"
    iid = db.insert("ideas", {**d, "created_at": db.now()})
    return db.one("SELECT * FROM ideas WHERE id=?", (iid,))


@router.put("/ideas/{iid}")
def edit_idea(iid: int, body: IdeaIn):
    d = {k: v for k, v in body.model_dump().items() if v is not None}
    db.update("ideas", "id=?", (iid,), d)
    return db.one("SELECT * FROM ideas WHERE id=?", (iid,))


@router.delete("/ideas/{iid}")
def del_idea(iid: int):
    db.update("ideas", "id=?", (iid,), {"status": "archived"})
    return {"ok": True}


@router.post("/ideas/{iid}/hooks")
def hooks(iid: int):
    try:
        return {"hooks": ideas_svc.generate_hooks(iid)}
    except llm.LLMUnavailable as e:
        raise HTTPException(503, f"Claude unavailable: {e}") from None
    except ValueError as e:
        raise HTTPException(400, str(e)) from None


@router.post("/ideas/suggest")
def suggest():
    try:
        return {"created": ideas_svc.suggest()}
    except llm.LLMUnavailable as e:
        raise HTTPException(503, f"Claude unavailable: {e}") from None
    except ValueError as e:
        raise HTTPException(502, str(e)) from None


@router.get("/calendar")
def calendar(start: str | None = None):
    return ideas_svc.calendar(date.fromisoformat(start) if start else None)
