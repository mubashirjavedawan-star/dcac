"""Paths and static configuration. Everything lives inside this folder (data/)."""
from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("CF_DATA_DIR", BASE_DIR / "data"))
DB_PATH = Path(os.environ.get("CF_DB_PATH", DATA_DIR / "factory.db"))
PRODUCTIONS_DIR = DATA_DIR / "productions"   # per-video working folders (assets, renders)
BACKUP_DIR = DATA_DIR / "backups"
STATIC_DIR = BASE_DIR / "static"

HOST = "127.0.0.1"   # never bind to 0.0.0.0
PORT = int(os.environ.get("CF_PORT", "8000"))

# When CF_TESTING=1 the background worker/scheduler threads are not started automatically.
TESTING = os.environ.get("CF_TESTING") == "1"

for d in (DATA_DIR, PRODUCTIONS_DIR, BACKUP_DIR):
    d.mkdir(parents=True, exist_ok=True)
