import json
from datetime import date, timedelta

from app.domain.ports.providers import ComponentState
from app.infrastructure.health_probes import ForecastLedgerProbe
from app.infrastructure.persistence.jsonl_forecast_ledger import JsonlForecastLedger


def _ledger(path, origin):
    JsonlForecastLedger(path).append({"type": "prediction", "ticker": path.stem, "origin_date": origin.isoformat()})


def test_all_fresh_is_live_and_lists_every_ticker(tmp_path):
    for t in ("NVDA", "AMD"):
        _ledger(tmp_path / f"{t}.jsonl", date.today() - timedelta(days=1))
    health = ForecastLedgerProbe(tmp_path, ["NVDA", "AMD"]).check()
    assert health.state is ComponentState.LIVE
    assert "NVDA" in health.detail and "AMD" in health.detail


def test_one_stale_or_missing_ticker_is_not_hidden(tmp_path):
    _ledger(tmp_path / "NVDA.jsonl", date.today())
    _ledger(tmp_path / "AMD.jsonl", date.today() - timedelta(days=10))
    assert ForecastLedgerProbe(tmp_path, ["NVDA", "AMD"]).check().state is ComponentState.ON_CALL
    missing = ForecastLedgerProbe(tmp_path, ["NVDA", "AMD", "MSFT"]).check()
    assert missing.state is ComponentState.OFFLINE and "MSFT: not started" in missing.detail


def test_tampered_ledger_is_offline_even_if_fresh(tmp_path):
    path = tmp_path / "NVDA.jsonl"
    _ledger(path, date.today())
    record = json.loads(path.read_text(encoding="utf-8"))
    record["origin_date"] = (date.today() - timedelta(days=1)).isoformat()  # utólagos átírás
    path.write_text(json.dumps(record) + "\n", encoding="utf-8")
    health = ForecastLedgerProbe(tmp_path, ["NVDA"]).check()
    assert health.state is ComponentState.OFFLINE and "chain broken" in health.detail
