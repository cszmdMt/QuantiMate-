from datetime import datetime, timezone

from app.application.use_cases.evaluate_alerts import AlertResult
from app.domain.entities.alert import AlertKind, AlertRule
from app.infrastructure.persistence.database import SqliteDatabase
from app.infrastructure.persistence.sql_alert_event_repo import SqlAlertEventRepository
from app.infrastructure.persistence.sql_alert_repo import SqlAlertRuleRepository

NOW = datetime(2026, 12, 12, tzinfo=timezone.utc)


def test_one_event_per_rule_and_day(tmp_path):
    db = SqliteDatabase(tmp_path / "qm.sqlite3")
    rule = SqlAlertRuleRepository(db).add(AlertRule(AlertKind.DRIFT_ALARM, "NVDA", NOW))
    events = SqlAlertEventRepository(db)
    hit = AlertResult(rule, "triggered", "Friss drift-riasztás", "2026-12-11")
    quiet = AlertResult(rule, "quiet", "nincs", "2026-12-11")
    assert len(events.record_triggered([hit, quiet])) == 1
    assert events.record_triggered([hit]) == []          # ugyanaz a nap: nem ismétlődik
    assert len(events.record_triggered([AlertResult(rule, "triggered", "x", "2026-12-14")])) == 1
    recent = events.recent()
    assert [e["as_of"] for e in recent] == ["2026-12-14", "2026-12-11"]
    assert recent[0]["channel"] == "in_app"
