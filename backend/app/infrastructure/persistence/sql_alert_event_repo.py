"""Riasztási események naplója (SQLite) — szabályonként és naponként legfeljebb egy esemény."""

from __future__ import annotations

from datetime import datetime, timezone

from app.application.use_cases.evaluate_alerts import AlertResult
from app.infrastructure.persistence.database import SqliteDatabase


class SqlAlertEventRepository:
    def __init__(self, database: SqliteDatabase) -> None:
        self._db = database

    def record_triggered(self, results: list[AlertResult]) -> list[dict]:
        """A jelző eredményeket rögzíti; az aznapi (as_of) ismétlést kihagyja. Visszaadja az újakat."""
        created = []
        with self._db.connect() as connection:
            for result in results:
                if result.status != "triggered" or not result.as_of or result.rule.rule_id is None:
                    continue
                cursor = connection.execute(
                    "INSERT OR IGNORE INTO alert_events (rule_id, ticker, kind, message, as_of, created_at)"
                    " VALUES (?, ?, ?, ?, ?, ?)",
                    (
                        result.rule.rule_id,
                        result.rule.ticker,
                        result.rule.kind.value,
                        result.message,
                        result.as_of,
                        datetime.now(timezone.utc).isoformat(timespec="seconds"),
                    ),
                )
                if cursor.rowcount:
                    created.append({"rule_id": result.rule.rule_id, "kind": result.rule.kind.value, "message": result.message})
        return created

    def recent(self, limit: int = 20) -> list[dict]:
        with self._db.connect() as connection:
            rows = connection.execute(
                "SELECT e.id, e.rule_id, e.ticker, e.kind, e.message, e.as_of, e.created_at, r.channel"
                " FROM alert_events e LEFT JOIN alert_rules r ON r.id = e.rule_id"
                " ORDER BY e.id DESC LIMIT ?",
                (max(1, min(limit, 200)),),
            ).fetchall()
        return [dict(row) for row in rows]
