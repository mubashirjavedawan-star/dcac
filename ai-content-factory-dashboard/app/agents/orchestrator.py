"""Master Orchestrator: owns the production workflow state machine.

It creates productions, turns each stage into a structured job for the right agent, stores every agent
output on its stage, opens approval gates (it never skips one), and advances only after approval."""
from __future__ import annotations

from pathlib import Path

from .. import activity, db, jobs
from ..defaults import STAGES
from ..services import video

STAGE_JOB = {
    "research": "research.run",
    "fact_check": "fact_checker.fact_check",
    "script_writing": "script_writer.write_script",
    "visual_planning": "visual_director.visual_plan",
    "asset_collection": "visual_director.collect_assets",
    "voice_generation": "video_editor.voice_generation",
    "video_editing": "video_editor.video_editing",
    "quality_control": "quality_control.check",
    "publishing_prep": "seo_manager.publishing_prep",
}
# which agent stage is re-run when you press "Request changes" on an approval
CHANGES_RERUN = {"topic": "research", "script": "script_writing", "visual_plan": "visual_planning",
                 "final_video": "video_editing", "publishing": "publishing_prep"}
APPROVAL_TITLES = {"topic": "Select the topic", "script": "Approve the final script",
                   "visual_plan": "Approve the visual plan", "final_video": "Approve the final video",
                   "publishing": "Approve publishing preparation"}

STAGE_DEF = {s["key"]: s for s in STAGES}


# ------------------------------------------------------------------ helpers
def stages_of(pid: int) -> list[dict]:
    return db.query("SELECT * FROM stages WHERE production_id=? ORDER BY position", (pid,))


def stage(pid: int, key: str) -> dict | None:
    return db.one("SELECT * FROM stages WHERE production_id=? AND stage_key=?", (pid, key))


def out(pid: int, key: str) -> dict:
    st = stage(pid, key)
    return (st or {}).get("output") or {}


def _touch(pid: int, **kw):
    db.update("productions", "id=?", (pid,), {"updated_at": db.now(), **kw})


def selected_topic(pid: int) -> dict:
    return out(pid, "topic_selection").get("selected") or {}


# ------------------------------------------------------------------ create
def create_production(title: str | None = None, topic: dict | None = None, idea_id: int | None = None,
                      reuse_today_research: bool = False) -> int:
    """topic given (from research item / idea): Research stage is completed immediately with that topic as the
    only candidate — you still have to approve it at Topic Selection."""
    pid = db.insert("productions", {"title": title or (topic or {}).get("title") or "New video",
                                    "topic": (topic or {}).get("title") or "To be selected from research",
                                    "category": (topic or {}).get("category"), "idea_id": idea_id,
                                    "research_item_id": (topic or {}).get("research_item_id"),
                                    "status": "active", "current_stage": "research",
                                    "created_at": db.now(), "updated_at": db.now()})
    for i, s in enumerate(STAGES):
        db.insert("stages", {"production_id": pid, "stage_key": s["key"], "position": i, "name": s["name"],
                             "kind": s["kind"], "agent_key": s.get("agent"), "approval_kind": s.get("approval_kind"),
                             "status": "pending"})
    video.production_dir(pid)
    activity.log("production_created", f"Production #{pid} created", agent_key="orchestrator", production_id=pid)
    if topic:
        st = stage(pid, "research")
        db.update("stages", "id=?", (st["id"],), {"status": "completed", "started_at": db.now(), "completed_at": db.now(),
                  "output": {"top": [topic], "source": "idea library" if idea_id else "research item"}})
        advance(pid)
    else:
        start_stage(stage(pid, "research"), {"reuse_today": reuse_today_research})
    return pid


# ------------------------------------------------------------------ stage inputs
def build_input(st: dict) -> dict:
    pid, key = st["production_id"], st["stage_key"]
    topic = selected_topic(pid)
    script = out(pid, "script_writing")
    plan = out(pid, "visual_planning")
    if key == "fact_check":
        return {"topic": topic}
    if key == "script_writing":
        return {"topic": topic, "fact_check": out(pid, "fact_check")}
    if key == "visual_planning":
        return {"script": script}
    if key == "asset_collection":
        return {"visual_plan": plan}
    if key == "voice_generation":
        return {"script": script}
    if key == "video_editing":
        return {"script": script, "visual_plan": plan, "assets": out(pid, "asset_collection"),
                "voice": out(pid, "voice_generation")}
    if key == "quality_control":
        return {"render": out(pid, "video_editing"), "script": script}
    if key == "publishing_prep":
        return {"script": script, "topic": topic}
    return {}


def start_stage(st: dict, extra: dict | None = None):
    pid = st["production_id"]
    _touch(pid, current_stage=st["stage_key"], status="active")
    attempts = (st.get("attempts") or 0) + 1
    if st["kind"] == "agent":
        payload = {**build_input(st), **(extra or {})}
        db.update("stages", "id=?", (st["id"],), {"status": "queued", "started_at": db.now(), "completed_at": None,
                                                  "error": None, "attempts": attempts})
        jobs.enqueue(STAGE_JOB[st["stage_key"]], st["agent_key"], payload, production_id=pid, stage_id=st["id"])
    elif st["kind"] == "approval":
        db.update("stages", "id=?", (st["id"],), {"status": "awaiting_approval", "started_at": db.now(),
                                                  "error": None, "attempts": attempts})
        _open_approval(st, st["approval_kind"], _approval_payload(st))
    else:  # system: final preview
        db.update("stages", "id=?", (st["id"],), {"status": "running", "started_at": db.now(), "attempts": attempts})
        render = out(pid, "video_editing")
        if render.get("path") and Path(render["path"]).exists():
            db.update("stages", "id=?", (st["id"],), {"status": "completed", "completed_at": db.now(),
                      "output": {"video_url": f"/api/productions/{pid}/video", "path": render["path"]}})
            advance(pid)
        else:
            db.update("stages", "id=?", (st["id"],), {"status": "failed", "error": "Rendered video file not found"})


def _approval_payload(st: dict) -> dict:
    pid, kind = st["production_id"], st["approval_kind"]
    if kind == "topic":
        return {"candidates": out(pid, "research").get("top", [])}
    if kind == "script":
        return {"script": out(pid, "script_writing"), "fact_check": out(pid, "fact_check")}
    if kind == "final_video":
        return {"video_url": f"/api/productions/{pid}/video", "qc": out(pid, "quality_control")}
    return {}


def _open_approval(st: dict, kind: str, payload: dict):
    db.execute("UPDATE approvals SET status='superseded', decided_at=? WHERE stage_id=? AND status='pending'",
               (db.now(), st["id"]))
    aid = db.insert("approvals", {"production_id": st["production_id"], "stage_id": st["id"], "kind": kind,
                                  "title": APPROVAL_TITLES[kind], "payload": payload, "status": "pending",
                                  "created_at": db.now()})
    activity.log("approval_requested", f"Approval needed: {APPROVAL_TITLES[kind]} (production #{st['production_id']})",
                 agent_key="orchestrator", production_id=st["production_id"], details={"approval_id": aid})
    return aid


# ------------------------------------------------------------------ advance
def advance(pid: int):
    for st in stages_of(pid):
        if st["status"] == "completed":
            continue
        if st["status"] in ("pending",):
            start_stage(st)
        return
    _touch(pid, status="completed", current_stage="done")
    prod = db.one("SELECT idea_id FROM productions WHERE id=?", (pid,))
    if prod and prod.get("idea_id"):
        db.update("ideas", "id=?", (prod["idea_id"],), {"status": "done"})
    activity.log("production_completed", f"Production #{pid} is ready for manual publishing",
                 agent_key="orchestrator", production_id=pid)


def on_job_finished(job: dict, ok: bool):
    if not job.get("stage_id"):
        return
    st = db.one("SELECT * FROM stages WHERE id=?", (job["stage_id"],))
    if not st or st["status"] not in ("queued", "running"):
        return
    pid = st["production_id"]
    if job["status"] == "cancelled":
        db.update("stages", "id=?", (st["id"],), {"status": "failed", "error": "Stopped by user"})
        return
    if not ok:
        db.update("stages", "id=?", (st["id"],), {"status": "failed", "error": job.get("error")})
        _touch(pid, status="blocked")
        return
    output = job.get("output") or {}
    if st["stage_key"] == "research" and not output.get("top"):
        db.update("stages", "id=?", (st["id"],), {"status": "failed", "output": output,
                  "error": "Research found no candidate topics. Check feeds/connections or add manual links, then Retry."})
        _touch(pid, status="blocked")
        return
    if st["stage_key"] == "fact_check" and output.get("verdict") == "rejected":
        db.update("stages", "id=?", (st["id"],), {"status": "rejected", "output": output, "completed_at": db.now(),
                  "error": f"Fact Checker rejected the topic: {output.get('summary')}"})
        _touch(pid, status="blocked")
        activity.log("topic_rejected", f"Fact Checker rejected the topic of production #{pid}: {output.get('summary')}",
                     "warning", agent_key="fact_checker", production_id=pid)
        return
    if st["stage_key"] == "script_writing":
        activity.log("script_created", f"Script created for production #{pid}", agent_key="script_writer", production_id=pid)
        if output.get("title"):
            _touch(pid, title=output["title"])
    gate = STAGE_DEF[st["stage_key"]].get("gate")
    if gate:
        db.update("stages", "id=?", (st["id"],), {"status": "awaiting_approval", "output": output})
        payload = {"visual_plan": output} if gate == "visual_plan" else {"publishing": output}
        _open_approval(st, gate, payload)
        return
    db.update("stages", "id=?", (st["id"],), {"status": "completed", "output": output, "completed_at": db.now()})
    advance(pid)


# ------------------------------------------------------------------ approvals
def decide(approval_id: int, decision: str, note: str | None = None, selection: int | None = None) -> dict:
    ap = db.one("SELECT * FROM approvals WHERE id=?", (approval_id,))
    if not ap or ap["status"] != "pending":
        raise ValueError("Approval not found or already decided")
    if decision not in ("approved", "rejected", "changes_requested"):
        raise ValueError("decision must be approved, rejected or changes_requested")
    st = db.one("SELECT * FROM stages WHERE id=?", (ap["stage_id"],))
    pid = ap["production_id"]
    if decision == "approved" and ap["kind"] == "topic":
        cands = (ap.get("payload") or {}).get("candidates") or []
        if selection is None or not (0 <= selection < len(cands)):
            raise ValueError("Choose which topic to approve")
    db.update("approvals", "id=?", (approval_id,), {"status": decision, "decision_note": note, "decided_at": db.now()})
    activity.log("approval_decided", f"{ap['title']}: {decision.replace('_', ' ')}" + (f" — {note}" if note else ""),
                 production_id=pid, details={"approval_id": approval_id, "selection": selection})
    if decision == "approved":
        output = dict(st.get("output") or {})
        output["approval"] = {"id": approval_id, "note": note, "decided_at": db.now()}
        if ap["kind"] == "topic":
            chosen = ap["payload"]["candidates"][selection]
            output["selected"] = chosen
            db.update("productions", "id=?", (pid,), {"topic": chosen.get("title"), "title": chosen.get("title"),
                                                     "research_item_id": chosen.get("id")})
        db.update("stages", "id=?", (st["id"],), {"status": "completed", "output": output, "completed_at": db.now()})
        advance(pid)
    elif decision == "rejected":
        db.update("stages", "id=?", (st["id"],), {"status": "rejected", "error": f"Rejected by you: {note or ''}"})
        _touch(pid, status="blocked")
    else:
        rerun_key = CHANGES_RERUN[ap["kind"]]
        target = stage(pid, rerun_key)
        # everything from the re-run stage onwards goes back to pending
        for s in stages_of(pid):
            if s["position"] > target["position"] and s["position"] <= st["position"]:
                db.update("stages", "id=?", (s["id"],), {"status": "pending"})
        prev = {}
        if rerun_key == "script_writing":
            prev = {"previous_script": out(pid, "script_writing")}
        start_stage(stage(pid, rerun_key), {"feedback": note or "Please improve.", **prev})
    return db.one("SELECT * FROM approvals WHERE id=?", (approval_id,))


# ------------------------------------------------------------------ user actions
def retry_stage(stage_id: int):
    st = db.one("SELECT * FROM stages WHERE id=?", (stage_id,))
    if not st:
        raise ValueError("Stage not found")
    if st["status"] in ("queued", "running"):
        raise ValueError("Stage is already running")
    for s in stages_of(st["production_id"]):
        if s["position"] > st["position"] and s["status"] != "pending":
            db.update("stages", "id=?", (s["id"],), {"status": "pending"})
    start_stage(st)


def back_to_topic_selection(pid: int):
    """After a Fact Checker rejection: pick another candidate from the same research."""
    sel = stage(pid, "topic_selection")
    for s in stages_of(pid):
        if s["position"] >= sel["position"]:
            db.update("stages", "id=?", (s["id"],), {"status": "pending", "error": None})
    start_stage(stage(pid, "topic_selection"))


def cancel_production(pid: int):
    for j in db.query("SELECT id FROM jobs WHERE production_id=? AND status IN ('queued','running')", (pid,)):
        jobs.cancel(j["id"])
    db.execute("UPDATE approvals SET status='superseded', decided_at=? WHERE production_id=? AND status='pending'",
               (db.now(), pid))
    _touch(pid, status="cancelled")
    activity.log("production_cancelled", f"Production #{pid} cancelled", "warning", production_id=pid)


def setup():
    jobs.on_finished(on_job_finished)
