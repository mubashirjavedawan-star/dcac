"""Sequential job queue. ONE worker thread runs ONE job at a time, so the PC is never asked to run two
heavy tasks (Claude calls, FFmpeg renders) at once. Jobs are persisted in SQLite."""
from __future__ import annotations

import sqlite3
import threading
import time
import traceback

from . import activity, db

_handlers: dict = {}          # job type -> callable(ctx) -> dict
_listeners: list = []         # callables(job, ok) after each job (orchestrator hooks in here)
_stop = threading.Event()
_thread: threading.Thread | None = None
_current = {"job_id": None}


class JobCancelled(RuntimeError):
    pass


class JobContext:
    def __init__(self, job: dict):
        self.job = job
        self.input = job.get("input") or {}

    def cancelled(self) -> bool:
        return bool(db.scalar("SELECT cancel_requested FROM jobs WHERE id=?", (self.job["id"],)))

    def check(self):
        if self.cancelled():
            raise JobCancelled("Stopped by user")

    def message(self, from_agent: str, to_agent: str, kind: str, payload: dict):
        db.insert("agent_messages", {"job_id": self.job["id"], "from_agent": from_agent, "to_agent": to_agent,
                                     "kind": kind, "payload": payload, "created_at": db.now()})


def register(job_type: str, fn):
    _handlers[job_type] = fn


def on_finished(fn):
    _listeners.append(fn)


def enqueue(job_type: str, agent_key: str | None = None, payload: dict | None = None,
            production_id: int | None = None, stage_id: int | None = None,
            schedule_key: str | None = None) -> int | None:
    """Returns job id, or None when a job with the same schedule_key already exists (duplicate prevented)."""
    if stage_id is not None:
        dup = db.one("SELECT id FROM jobs WHERE stage_id=? AND status IN ('queued','running')", (stage_id,))
        if dup:
            return dup["id"]
    try:
        jid = db.insert("jobs", {"type": job_type, "agent_key": agent_key, "input": payload or {},
                                 "production_id": production_id, "stage_id": stage_id,
                                 "schedule_key": schedule_key, "status": "queued", "created_at": db.now()})
    except sqlite3.IntegrityError:
        return None
    if agent_key:
        db.insert("agent_messages", {"job_id": jid, "from_agent": "orchestrator" if agent_key != "orchestrator" else "user",
                                     "to_agent": agent_key, "kind": "task",
                                     "payload": {"type": job_type, "input": payload or {}}, "created_at": db.now()})
    return jid


def cancel(job_id: int) -> str:
    job = db.one("SELECT * FROM jobs WHERE id=?", (job_id,))
    if not job:
        return "not_found"
    if job["status"] == "queued":
        db.update("jobs", "id=?", (job_id,), {"status": "cancelled", "finished_at": db.now(), "error": "Cancelled by user"})
        _notify(db.one("SELECT * FROM jobs WHERE id=?", (job_id,)), False)
        return "cancelled"
    if job["status"] == "running":
        db.update("jobs", "id=?", (job_id,), {"cancel_requested": 1})
        return "stopping"
    return job["status"]


def _next_job() -> dict | None:
    return db.one("""SELECT j.* FROM jobs j LEFT JOIN agents a ON a.key=j.agent_key
                     WHERE j.status='queued' AND (j.agent_key IS NULL OR (a.enabled=1 AND a.paused=0))
                     ORDER BY j.id LIMIT 1""")


def _notify(job, ok):
    for fn in _listeners:
        try:
            fn(job, ok)
        except Exception:  # noqa: BLE001
            activity.log("error", f"Workflow hook failed after job #{job['id']}", "error",
                         details={"trace": traceback.format_exc()[-2000:]})


def run_one() -> bool:
    """Run the next queued job synchronously. Returns False when the queue is empty. Used by worker + tests."""
    job = _next_job()
    if not job:
        return False
    n = db.execute("UPDATE jobs SET status='running', started_at=? WHERE id=? AND status='queued'", (db.now(), job["id"]))
    if not n:
        return True
    job = db.one("SELECT * FROM jobs WHERE id=?", (job["id"],))
    _current["job_id"] = job["id"]
    if job.get("stage_id"):
        db.execute("UPDATE stages SET status='running' WHERE id=? AND status='queued'", (job["stage_id"],))
    agent = job["agent_key"]
    if agent:
        activity.log("agent_started", f"{agent} started {job['type']} (job #{job['id']})", agent_key=agent,
                     production_id=job["production_id"])
        db.update("agents", "key=?", (agent,), {"last_run_at": db.now()})
    handler = _handlers.get(job["type"])
    try:
        if handler is None:
            raise RuntimeError(f"No handler for job type {job['type']}")
        output = handler(JobContext(job)) or {}
        db.update("jobs", "id=?", (job["id"],), {"status": "completed", "output": output, "finished_at": db.now()})
        if agent:
            db.update("agents", "key=?", (agent,), {"last_error": None})
            db.insert("agent_messages", {"job_id": job["id"], "from_agent": agent, "to_agent": "orchestrator",
                                         "kind": "result", "payload": output, "created_at": db.now()})
            activity.log("agent_completed", f"{agent} completed {job['type']} (job #{job['id']})", agent_key=agent,
                         production_id=job["production_id"])
        ok = True
    except JobCancelled as e:
        db.update("jobs", "id=?", (job["id"],), {"status": "cancelled", "error": str(e), "finished_at": db.now()})
        activity.log("job_cancelled", f"Job #{job['id']} stopped by user", "warning", agent_key=agent,
                     production_id=job["production_id"])
        ok = False
    except Exception as e:  # noqa: BLE001
        msg = str(e) or e.__class__.__name__
        if e.__class__.__name__ == "LLMCancelled":
            db.update("jobs", "id=?", (job["id"],), {"status": "cancelled", "error": msg, "finished_at": db.now()})
            ok = False
        else:
            db.update("jobs", "id=?", (job["id"],), {"status": "failed", "error": msg, "finished_at": db.now()})
            if agent:
                db.update("agents", "key=?", (agent,), {"last_error": msg[:1000]})
                db.insert("agent_messages", {"job_id": job["id"], "from_agent": agent, "to_agent": "orchestrator",
                                             "kind": "error", "payload": {"error": msg}, "created_at": db.now()})
            activity.log("error", f"{agent or 'system'} failed {job['type']}: {msg[:300]}", "error", agent_key=agent,
                         production_id=job["production_id"],
                         details={"job_id": job["id"], "trace": traceback.format_exc()[-3000:]})
            ok = False
    finally:
        _current["job_id"] = None
    _notify(db.one("SELECT * FROM jobs WHERE id=?", (job["id"],)), ok)
    return True


def _loop():
    while not _stop.is_set():
        try:
            if not run_one():
                _stop.wait(1.0)
        except Exception:  # noqa: BLE001
            traceback.print_exc()
            _stop.wait(2.0)


def recover_interrupted():
    n = db.execute("UPDATE jobs SET status='failed', error='Interrupted: the app was closed while this job ran', "
                   "finished_at=? WHERE status='running'", (db.now(),))
    if n:
        activity.log("error", f"{n} job(s) were interrupted by an app restart — retry them from the workflow board",
                     "warning")
        for st in db.query("SELECT id FROM stages WHERE status IN ('running','queued')"):
            db.update("stages", "id=?", (st["id"],), {"status": "failed", "error": "Interrupted by app restart"})


def start():
    global _thread
    if _thread and _thread.is_alive():
        return
    _stop.clear()
    _thread = threading.Thread(target=_loop, name="job-worker", daemon=True)
    _thread.start()


def stop():
    _stop.set()


def worker_alive() -> bool:
    return bool(_thread and _thread.is_alive())


def current_job_id():
    return _current["job_id"]


def wait_idle(timeout: float = 30) -> None:
    end = time.time() + timeout
    while time.time() < end:
        if not db.one("SELECT id FROM jobs WHERE status IN ('queued','running')"):
            return
        time.sleep(0.2)
