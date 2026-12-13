"""A napi feladat Hírkörnyezet-lépése: hibatűrés, életjel, as_of, események — hálózat nélkül."""

import json
from datetime import date, datetime, timezone
from types import SimpleNamespace

import pytest

from app.application.services.daily_workflow import MIN_HISTORY
from app.domain.entities.news_context import AssessmentStatus, NewsAssessment, UpcomingEvent
from app.infrastructure.config.settings import Settings
from app.infrastructure.news.ledger_events import ForecastLedgerEvents
from app.infrastructure.persistence.jsonl_forecast_ledger import JsonlForecastLedger
from app.infrastructure.workers import daily_job
from tests.helpers import make_bars


class Provider:
    def __init__(self, bars):
        self.bars = bars

    def completed_bars(self, ticker, now):
        return self.bars


def _settings(tmp_path) -> Settings:
    return Settings(
        storage_dir=tmp_path,
        data_dir=tmp_path / "data",
        ledger_dir=tmp_path / "ledger",
        news_dir=tmp_path / "news",
        database_file=tmp_path / "qm.sqlite",
        tickers=["NVDA"],
    )


@pytest.fixture()
def offline_job(tmp_path, monkeypatch):
    """A napi feladat teszt-árfolyamsorral, a valódi .env és naplózás nélkül."""
    settings = _settings(tmp_path)
    bars = make_bars(MIN_HISTORY + 30)
    monkeypatch.setattr(daily_job, "get_settings", lambda: settings)
    monkeypatch.setattr(daily_job, "QuantimateDailyBars", lambda data_dir: Provider(bars))
    monkeypatch.setattr(daily_job, "load_environment", lambda env_file: None)
    monkeypatch.setattr(daily_job, "configure_logging", lambda log_dir: None)
    return settings


def _heartbeat(settings) -> dict:
    return json.loads((settings.storage_dir / "job_logs" / daily_job.HEARTBEAT_FILE).read_text(encoding="utf-8"))


def test_news_failure_does_not_break_the_forecast_or_the_heartbeat(offline_job, monkeypatch):
    def explode(settings):
        raise RuntimeError("a hírlépés elhasalt")

    monkeypatch.setattr(daily_job, "build_news_use_case", explode)
    exit_code = daily_job.main(["--no-enrich", "--backfill-days", "5"])

    assert exit_code == 0
    records = JsonlForecastLedger(offline_job.ledger_path / "NVDA.jsonl").read()
    assert any(r.get("type") == "prediction" for r in records)
    beat = _heartbeat(offline_job)
    assert beat["ok"] is True and beat["tickers"]["NVDA"]["ok"] is True
    assert beat["news"] == {"ok": False, "results": {"NVDA": "HIBA: RuntimeError"}}
    assert not (offline_job.news_path / "NVDA.jsonl").exists()


def test_failing_use_case_per_ticker_is_contained(offline_job, monkeypatch):
    class Exploding:
        def execute(self, ticker, as_of):
            raise ConnectionError("nincs hálózat")

    monkeypatch.setattr(daily_job, "build_news_use_case", lambda settings: Exploding())
    assert daily_job.main(["--no-enrich", "--backfill-days", "5"]) == 0
    beat = _heartbeat(offline_job)
    assert beat["ok"] is True and beat["news"]["results"] == {"NVDA": "HIBA: ConnectionError"}


def test_news_step_uses_the_latest_forecast_day(offline_job, monkeypatch):
    seen = []

    class Recorder:
        def execute(self, ticker, as_of):
            seen.append((ticker, as_of))
            return NewsAssessment(ticker, as_of, datetime.now(timezone.utc), AssessmentStatus.NO_API_KEY)

    monkeypatch.setattr(daily_job, "build_news_use_case", lambda settings: Recorder())
    daily_job.main(["--no-enrich", "--backfill-days", "5"])
    origins = [r["origin_date"] for r in JsonlForecastLedger(offline_job.ledger_path / "NVDA.jsonl").read() if r.get("type") == "prediction"]
    assert seen == [("NVDA", date.fromisoformat(max(origins)))]
    assert _heartbeat(offline_job)["news"] == {"ok": True, "results": {"NVDA": "no_api_key"}}


def test_no_news_flag_and_dry_run_skip_the_step(offline_job, monkeypatch):
    def forbidden(settings):
        raise AssertionError("nem futhat")

    monkeypatch.setattr(daily_job, "build_news_use_case", forbidden)
    daily_job.main(["--no-enrich", "--backfill-days", "5", "--no-news"])
    assert "news" not in _heartbeat(offline_job)
    daily_job.main(["--no-enrich", "--dry-run"])  # semmit nem ír, hírlépés sincs


def test_heartbeat_format_is_unchanged_without_news(tmp_path):
    path = tmp_path / "beat.json"
    daily_job.write_heartbeat(path, ok=True, results={"NVDA": "ok"})
    assert set(json.loads(path.read_text(encoding="utf-8"))) == {"finished_at", "ok", "results", "tickers"}


@pytest.mark.parametrize(
    "now, expected",
    [
        (datetime(2026, 12, 11, 22, 0, tzinfo=timezone.utc), date(2026, 12, 11)),   # péntek, zárás után
        (datetime(2026, 12, 11, 15, 0, tzinfo=timezone.utc), date(2026, 12, 10)),   # péntek, zárás előtt
        (datetime(2026, 12, 13, 12, 0, tzinfo=timezone.utc), date(2026, 12, 11)),   # vasárnap
        (datetime(2026, 12, 26, 12, 0, tzinfo=timezone.utc), date(2026, 12, 24)),   # karácsony után
    ],
)
def test_last_completed_session(now, expected):
    assert daily_job.last_completed_session(now) == expected


def test_as_of_falls_back_to_the_calendar_without_forecast(tmp_path):
    settings = SimpleNamespace(ledger_path=tmp_path)
    assert daily_job.news_as_of(settings, "AMD", datetime(2026, 12, 13, 12, tzinfo=timezone.utc)) == date(2026, 12, 11)


def test_upcoming_events_come_from_the_latest_enrichment(tmp_path):
    ledger = JsonlForecastLedger(tmp_path / "NVDA.jsonl")
    ledger.append({"type": "enrichment", "ticker": "NVDA", "origin_date": "2026-12-01",
                   "events": [{"type": "earnings", "date": "2026-12-05", "days_until": 4, "source": "yahoo"}]})
    ledger.append({"type": "enrichment", "ticker": "NVDA", "origin_date": "2026-12-11",
                   "events": [{"type": "earnings", "date": "2026-12-19", "days_until": 8, "source": "estimate"},
                              {"type": "dividend", "date": "2026-12-20"}]})
    events = ForecastLedgerEvents(lambda t: JsonlForecastLedger(tmp_path / f"{t}.jsonl"))
    assert events.upcoming("nvda", date(2026, 12, 13)) == [UpcomingEvent("earnings", date(2026, 12, 19), 6)]
    assert events.upcoming("NVDA", date(2026, 12, 19)) == []      # a mai/múltbeli esemény már nem közelgő
    assert events.upcoming("AMD", date(2026, 12, 13)) == []       # nincs napló
