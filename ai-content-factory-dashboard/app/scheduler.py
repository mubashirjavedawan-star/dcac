"""Clock that only runs while this app is running and the PC is awake. It never runs work itself:
it enqueues jobs into the sequential queue. Each scheduled action has a unique schedule_key
(e.g. research:2026-12-28) so restarting the app or a slow tick can never create duplicates."""
from __future__ import annotations

import threading
import traceback
from datetime import datetime

from . import activity, jobs, settings_store

_stop = threading.Event()
_thread: threading.Thread | None = None
_state = {"last_tick": None}


def _due(hhmm: str, now: datetime) -> bool:
    try:
        h, m = (int(x) for x in hhmm.split(":"))
    except ValueError:
        return False
    return (now.hour, now.minute) >= (h, m)


def tick(now: datetime | None = None) -> list[str]:
    """One scheduler pass. Returns the actions it enqueued (used by tests)."""
    now = now or datetime.now()
    _state["last_tick"] = now.isoformat(timespec="seconds")
    today = now.strftime("%Y-%m-%d")
    done = []
    if settings_store.get("backup").get("auto_backup_daily"):
        if jobs.enqueue("system.backup", None, {"label": "daily"}, schedule_key=f"backup:{today}"):
            done.append("backup")
    s = settings_store.get("schedule")
    if not s.get("automation_enabled"):
        return done
    if now.weekday() not in s.get("run_days", list(range(7))):
        return done
    if _due(s.get("research_time", "09:00"), now):
        if jobs.enqueue("research.run", "research", {"scheduled": True}, schedule_key=f"research:{today}"):
            activity.log("schedule_executed", f"Scheduled research queued for {today}", agent_key="orchestrator")
            done.append("research")
    if _due(s.get("production_time", "10:00"), now):
        target = int(s.get("daily_video_target") or 1)
        for n in range(1, target + 1):
            key = f"production:{today}:{n}"
            if jobs.enqueue("orchestrator.start_production", "orchestrator", {"reuse_today_research": True},
                            schedule_key=key):
                activity.log("schedule_executed", f"Scheduled production {n}/{target} queued for {today}",
                             agent_key="orchestrator")
                done.append(key)
    return done


def _loop():
    while not _stop.is_set():
        try:
            tick()
        except Exception:  # noqa: BLE001
            traceback.print_exc()
        _stop.wait(20)


def start():
    global _thread
    if _thread and _thread.is_alive():
        return
    _stop.clear()
    _thread = threading.Thread(target=_loop, name="scheduler", daemon=True)
    _thread.start()


def stop():
    _stop.set()


def status() -> dict:
    s = settings_store.get("schedule")
    return {"running": bool(_thread and _thread.is_alive()), "last_tick": _state["last_tick"],
            "automation_enabled": s.get("automation_enabled"), **s}
