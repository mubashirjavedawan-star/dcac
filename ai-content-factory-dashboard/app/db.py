"""SQLite persistence. One short-lived connection per operation (thread-safe, WAL mode)."""
from __future__ import annotations

import json
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Iterable

from . import config

_lock = threading.RLock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY, value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS agents (
  key TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, description TEXT NOT NULL,
  instructions TEXT NOT NULL, config TEXT NOT NULL DEFAULT '{}',
  enabled INTEGER NOT NULL DEFAULT 1, paused INTEGER NOT NULL DEFAULT 0,
  last_error TEXT, last_run_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, agent_key TEXT,
  production_id INTEGER, stage_id INTEGER, input TEXT NOT NULL DEFAULT '{}', output TEXT,
  status TEXT NOT NULL DEFAULT 'queued', error TEXT, schedule_key TEXT UNIQUE,
  cancel_requested INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, started_at TEXT, finished_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE TABLE IF NOT EXISTS agent_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER, from_agent TEXT NOT NULL, to_agent TEXT NOT NULL,
  kind TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, agent_key TEXT, title TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER NOT NULL, role TEXT NOT NULL,
  content TEXT NOT NULL, provider TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS research_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER, status TEXT NOT NULL, settings TEXT,
  summary TEXT, errors TEXT, started_at TEXT NOT NULL, finished_at TEXT
);
CREATE TABLE IF NOT EXISTS research_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, run_id INTEGER, module TEXT NOT NULL, title TEXT NOT NULL,
  url TEXT, source TEXT, published_at TEXT, summary TEXT, scores TEXT, total_score REAL,
  explanation TEXT, manual INTEGER NOT NULL DEFAULT 0, top_pick INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ideas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, category TEXT, hooks TEXT NOT NULL DEFAULT '[]',
  notes TEXT, source_url TEXT, research_item_id INTEGER, score REAL, status TEXT NOT NULL DEFAULT 'new',
  planned_date TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS productions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, topic TEXT NOT NULL, category TEXT,
  idea_id INTEGER, research_item_id INTEGER, status TEXT NOT NULL DEFAULT 'active', current_stage TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, production_id INTEGER NOT NULL, stage_key TEXT NOT NULL,
  position INTEGER NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, agent_key TEXT,
  approval_kind TEXT, status TEXT NOT NULL DEFAULT 'pending', started_at TEXT, completed_at TEXT,
  output TEXT, error TEXT, attempts INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS approvals (
  id INTEGER PRIMARY KEY AUTOINCREMENT, production_id INTEGER, stage_id INTEGER, kind TEXT NOT NULL,
  title TEXT NOT NULL, payload TEXT, status TEXT NOT NULL DEFAULT 'pending', decision_note TEXT,
  created_at TEXT NOT NULL, decided_at TEXT
);
CREATE TABLE IF NOT EXISTS platforms (
  platform TEXT PRIMARY KEY, connected INTEGER NOT NULL DEFAULT 0, handle TEXT, notes TEXT, last_sync TEXT
);
CREATE TABLE IF NOT EXISTS account_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT, platform TEXT NOT NULL, date TEXT NOT NULL,
  followers INTEGER, total_views INTEGER, total_likes INTEGER, total_comments INTEGER, total_shares INTEGER,
  reach INTEGER, source TEXT NOT NULL, is_demo INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL,
  UNIQUE(platform, date, source)
);
CREATE TABLE IF NOT EXISTS video_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT, platform TEXT NOT NULL, production_id INTEGER, video_ref TEXT NOT NULL,
  title TEXT, published_at TEXT, views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER, reach INTEGER,
  captured_at TEXT NOT NULL, source TEXT NOT NULL, is_demo INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT NOT NULL, price REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD', billing_cycle TEXT NOT NULL DEFAULT 'monthly', renewal_date TEXT,
  status TEXT NOT NULL DEFAULT 'active', platform TEXT NOT NULL DEFAULT 'all', notes TEXT,
  started_at TEXT, cancelled_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL,
  amount REAL NOT NULL, currency TEXT NOT NULL DEFAULT 'USD', production_id INTEGER, platform TEXT, notes TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, type TEXT NOT NULL, level TEXT NOT NULL DEFAULT 'info',
  message TEXT NOT NULL, agent_key TEXT, production_id INTEGER, details TEXT
);
CREATE INDEX IF NOT EXISTS idx_activity_ts ON activity(ts);
"""


def now() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(config.DB_PATH, timeout=30, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


@contextmanager
def tx():
    with _lock:
        conn = connect()
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


def init_db() -> None:
    with tx() as c:
        c.executescript(SCHEMA)


def _row(r: sqlite3.Row | None) -> dict | None:
    if r is None:
        return None
    d = dict(r)
    for k, v in list(d.items()):
        if k in JSON_COLS and isinstance(v, str):
            try:
                d[k] = json.loads(v)
            except ValueError:
                pass
    return d


JSON_COLS = {"errors", "config", "input", "output", "payload", "settings", "scores", "hooks", "details"}


def query(sql: str, params: Iterable[Any] = ()) -> list[dict]:
    with tx() as c:
        return [_row(r) for r in c.execute(sql, tuple(params)).fetchall()]


def one(sql: str, params: Iterable[Any] = ()) -> dict | None:
    with tx() as c:
        return _row(c.execute(sql, tuple(params)).fetchone())


def scalar(sql: str, params: Iterable[Any] = ()):
    with tx() as c:
        r = c.execute(sql, tuple(params)).fetchone()
        return r[0] if r else None


def execute(sql: str, params: Iterable[Any] = ()) -> int:
    """Run a write; returns lastrowid (or rowcount for UPDATE/DELETE)."""
    with tx() as c:
        cur = c.execute(sql, tuple(params))
        return cur.lastrowid if sql.lstrip().upper().startswith("INSERT") else cur.rowcount


def insert(table: str, data: dict) -> int:
    data = {k: (json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else v) for k, v in data.items()}
    cols = ", ".join(data)
    qs = ", ".join("?" for _ in data)
    return execute(f"INSERT INTO {table} ({cols}) VALUES ({qs})", data.values())


def update(table: str, where: str, params: Iterable[Any], data: dict) -> int:
    data = {k: (json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else v) for k, v in data.items()}
    sets = ", ".join(f"{k}=?" for k in data)
    return execute(f"UPDATE {table} SET {sets} WHERE {where}", [*data.values(), *params])


# ---------------------------------------------------------------- settings
def get_setting(key: str, default: Any = None) -> Any:
    r = one("SELECT value FROM settings WHERE key=?", (key,))
    if r is None:
        return default
    try:
        return json.loads(r["value"])
    except ValueError:
        return r["value"]


def set_setting(key: str, value: Any) -> None:
    execute(
        "INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        (key, json.dumps(value, ensure_ascii=False)),
    )


def all_settings() -> dict:
    out = {}
    for r in query("SELECT key, value FROM settings"):
        try:
            out[r["key"]] = json.loads(r["value"])
        except (ValueError, TypeError):
            out[r["key"]] = r["value"]
    return out
