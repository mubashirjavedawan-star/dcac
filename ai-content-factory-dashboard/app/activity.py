"""Activity log + notifications."""
from __future__ import annotations

from . import db


def log(type_: str, message: str, level: str = "info", agent_key: str | None = None,
        production_id: int | None = None, details: dict | None = None) -> int:
    return db.insert("activity", {
        "ts": db.now(), "type": type_, "level": level, "message": message,
        "agent_key": agent_key, "production_id": production_id, "details": details or {},
    })
