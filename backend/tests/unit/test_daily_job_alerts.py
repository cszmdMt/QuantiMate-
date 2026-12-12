from datetime import datetime, timezone
from types import SimpleNamespace

from app.application.services.daily_workflow import MIN_HISTORY, DailyWorkflow
from app.domain.entities.alert import AlertKind, AlertRule
from app.infrastructure.persistence.database import SqliteDatabase
from app.infrastructure.persistence.jsonl_forecast_ledger import JsonlForecastLedger
from app.infrastructure.persistence.sql_alert_event_repo import SqlAlertEventRepository
from app.infrastructure.persistence.sql_alert_repo import SqlAlertRuleRepository
from app.infrastructure.workers.daily_job import record_alerts
from tests.helpers import make_bars


class Provider:
    def __init__(self, bars):
        self.bars = bars

    def completed_bars(self, ticker, now):
        return self.bars


def test_daily_job_records_triggered_alerts_once(tmp_path):
    settings = SimpleNamespace(database_path=tmp_path / "qm.sqlite3", ledger_path=tmp_path / "ledger", tickers=["NVDA"])
    bars = make_bars(MIN_HISTORY + 30)
    last = bars[-1].day
    DailyWorkflow(
        Provider(bars), JsonlForecastLedger(settings.ledger_path / "NVDA.jsonl"),
        clock=lambda: datetime(last.year, last.month, last.day, 23, tzinfo=timezone.utc),
    ).run("NVDA", backfill_days=5)
    database = SqliteDatabase(settings.database_path)
    rules = SqlAlertRuleRepository(database)
    rules.add(AlertRule(AlertKind.VOLATILITY_ABOVE, "NVDA", datetime.now(timezone.utc), threshold=0.0001))
    rules.add(AlertRule(AlertKind.REGIME_CHANGE, "NVDA", datetime.now(timezone.utc)))  # nincs rezsim-adat → nem jelez
    created = record_alerts(settings)
    assert [e["kind"] for e in created] == ["volatility_above"]
    assert record_alerts(settings) == []
    assert len(SqlAlertEventRepository(database).recent()) == 1


def test_alert_failure_never_breaks_the_job(tmp_path):
    settings = SimpleNamespace(database_path=tmp_path, ledger_path=tmp_path, tickers=["NVDA"])  # könyvtár → sqlite hiba
    assert record_alerts(settings) == []
