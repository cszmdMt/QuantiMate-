import json
from datetime import date, timedelta

from app.domain.ports.providers import ComponentState
from app.infrastructure.health_probes import ForecastLedgerProbe


def _ledger(path, origin):
    path.write_text(json.dumps({"type": "prediction", "origin_date": origin.isoformat()}) + "\n", encoding="utf-8")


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
