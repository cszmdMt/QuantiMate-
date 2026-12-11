"""SQLite-alapú `IAlertRuleRepository`."""

from __future__ import annotations

from datetime import datetime

from app.domain.entities.alert import AlertChannel, AlertKind, AlertRule
from app.domain.exceptions import NotFoundError
from app.domain.ports.repositories import IAlertRuleRepository
from app.infrastructure.persistence.database import SqliteDatabase

COLUMNS = "id, kind, ticker, threshold, channel, enabled, created_at"


def _to_rule(row) -> AlertRule:
    return AlertRule(
        rule_id=row["id"],
        kind=AlertKind(row["kind"]),
        ticker=row["ticker"],
        threshold=row["threshold"],
        channel=AlertChannel(row["channel"]),
        enabled=bool(row["enabled"]),
        created_at=datetime.fromisoformat(row["created_at"]),
    )


class SqlAlertRuleRepository(IAlertRuleRepository):
    def __init__(self, database: SqliteDatabase) -> None:
        self._db = database

    def list(self) -> list[AlertRule]:
        with self._db.connect() as connection:
            rows = connection.execute(f"SELECT {COLUMNS} FROM alert_rules ORDER BY id").fetchall()
        return [_to_rule(row) for row in rows]

    def get(self, rule_id: int) -> AlertRule:
        with self._db.connect() as connection:
            row = connection.execute(f"SELECT {COLUMNS} FROM alert_rules WHERE id = ?", (rule_id,)).fetchone()
        if row is None:
            raise NotFoundError(f"Nincs ilyen szabály: {rule_id}")
        return _to_rule(row)

    def add(self, rule: AlertRule) -> AlertRule:
        with self._db.connect() as connection:
            cursor = connection.execute(
                "INSERT INTO alert_rules (kind, ticker, threshold, channel, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (rule.kind.value, rule.ticker, rule.threshold, rule.channel.value, int(rule.enabled), rule.created_at.isoformat()),
            )
            new_id = cursor.lastrowid
        return self.get(new_id)

    def update(self, rule: AlertRule) -> AlertRule:
        with self._db.connect() as connection:
            cursor = connection.execute(
                "UPDATE alert_rules SET kind = ?, ticker = ?, threshold = ?, channel = ?, enabled = ? WHERE id = ?",
                (rule.kind.value, rule.ticker, rule.threshold, rule.channel.value, int(rule.enabled), rule.rule_id),
            )
            if cursor.rowcount == 0:
                raise NotFoundError(f"Nincs ilyen szabály: {rule.rule_id}")
        return self.get(rule.rule_id)

    def delete(self, rule_id: int) -> None:
        with self._db.connect() as connection:
            cursor = connection.execute("DELETE FROM alert_rules WHERE id = ?", (rule_id,))
            if cursor.rowcount == 0:
                raise NotFoundError(f"Nincs ilyen szabály: {rule_id}")
