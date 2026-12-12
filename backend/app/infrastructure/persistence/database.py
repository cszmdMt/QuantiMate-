"""Helyi SQLite adatbázis (a Python beépített `sqlite3` moduljával, új függőség nélkül).

A fájl a `storage/db/` alatt van (gitignore-olt). Minden művelet rövid,
saját kapcsolatot nyit, a párhuzamos írásokat zár sorosítja.
"""

from __future__ import annotations

import sqlite3
import threading
from contextlib import contextmanager
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS trades (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    ticker       TEXT    NOT NULL,
    side         TEXT    NOT NULL,
    entry_date   TEXT    NOT NULL,
    entry_price  REAL    NOT NULL,
    quantity     REAL    NOT NULL,
    stop_price   REAL,
    target_price REAL,
    exit_date    TEXT,
    exit_price   REAL,
    notes        TEXT    NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS alert_rules (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    kind       TEXT    NOT NULL,
    ticker     TEXT    NOT NULL,
    threshold  REAL,
    channel    TEXT    NOT NULL DEFAULT 'in_app',
    enabled    INTEGER NOT NULL DEFAULT 1,
    created_at TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS alert_events (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_id    INTEGER NOT NULL,
    ticker     TEXT    NOT NULL,
    kind       TEXT    NOT NULL,
    message    TEXT    NOT NULL,
    as_of      TEXT    NOT NULL,
    created_at TEXT    NOT NULL,
    UNIQUE (rule_id, as_of)
);
"""


class SqliteDatabase:
    def __init__(self, path: Path) -> None:
        self._path = path
        self._lock = threading.Lock()
        self._initialized = False

    @contextmanager
    def connect(self):
        with self._lock:
            if not self._initialized:
                self._path.parent.mkdir(parents=True, exist_ok=True)
            connection = sqlite3.connect(self._path)
            connection.row_factory = sqlite3.Row
            try:
                if not self._initialized:
                    connection.executescript(SCHEMA)
                    self._initialized = True
                yield connection
                connection.commit()
            except Exception:
                connection.rollback()
                raise
            finally:
                connection.close()
