"""Consistent SQLite backups (uses SQLite's online backup API)."""
from __future__ import annotations

import sqlite3
from datetime import datetime

from .. import config, settings_store


def make_backup(label: str = "manual") -> str:
    config.BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    name = f"factory_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{label}.db"
    dest = config.BACKUP_DIR / name
    src = sqlite3.connect(config.DB_PATH)
    dst = sqlite3.connect(dest)
    with dst:
        src.backup(dst)
    src.close()
    dst.close()
    keep = int(settings_store.get("backup").get("keep_last") or 14)
    files = sorted(config.BACKUP_DIR.glob("factory_*.db"))
    for old in files[:-keep]:
        old.unlink(missing_ok=True)
    return str(dest)


def list_backups() -> list[dict]:
    return [{"name": p.name, "size": p.stat().st_size,
             "modified": datetime.fromtimestamp(p.stat().st_mtime).isoformat(timespec="seconds")}
            for p in sorted(config.BACKUP_DIR.glob("factory_*.db"), reverse=True)]
