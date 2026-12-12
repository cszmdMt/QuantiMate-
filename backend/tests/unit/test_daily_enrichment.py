from datetime import date, datetime, timedelta, timezone

from app.application.services.daily_workflow import MIN_HISTORY, DailyWorkflow, Enrichers
from app.domain.entities.daily_forecast import EarningsEvent, RegimeReading, VolatilityModelForecast
from app.infrastructure.persistence.jsonl_forecast_ledger import JsonlForecastLedger
from tests.helpers import make_bars


class Provider:
    def __init__(self, bars):
        self.bars = bars

    def completed_bars(self, ticker, now):
        return self.bars


class SpyRegime:
    def __init__(self):
        self.last_days = []

    def estimate(self, ticker, bars):
        self.last_days.append(bars[-1].day)
        return RegimeReading("turbulent", "Turbulens", 0.81)


class FixedEarnings:
    def next_event(self, ticker, as_of):
        return EarningsEvent(as_of + timedelta(days=12), 12, "yahoo")


class BrokenVolatility:
    def forecast(self, ticker, bars):
        raise RuntimeError("nincs hálózat")


class FixedVolatility:
    def forecast(self, ticker, bars):
        return VolatilityModelForecast(0.031, "lgbm-test", bars[-1].day)


def _run(tmp_path, bars, enrichers, **kwargs):
    last = bars[-1].day
    ledger = JsonlForecastLedger(tmp_path / "NVDA.jsonl")
    clock = lambda: datetime(last.year, last.month, last.day, 23, tzinfo=timezone.utc)  # noqa: E731
    report = DailyWorkflow(Provider(bars), ledger, clock=clock, enrichers=enrichers).run("NVDA", **kwargs)
    return report, ledger


def test_latest_prediction_is_enriched_once_with_data_up_to_origin(tmp_path):
    bars = make_bars(MIN_HISTORY + 30)
    regime = SpyRegime()
    report, ledger = _run(tmp_path, bars, Enrichers(regime=regime, earnings=FixedEarnings(), volatility=FixedVolatility()), backfill_days=5)

    enrichments = [r for r in ledger.read() if r["type"] == "enrichment"]
    latest = max((r for r in ledger.read() if r["type"] == "prediction"), key=lambda r: r["origin_date"])
    assert len(enrichments) == 1
    assert enrichments[0]["prediction_hash"] == latest["hash"]
    assert enrichments[0]["regime"] == {"state": "turbulent", "label": "Turbulens", "probability": 0.81}
    assert enrichments[0]["events"][0]["days_until"] == 12
    assert enrichments[0]["vol_model"]["model"] == "lgbm-test"
    assert regime.last_days == [bars[-1].day]  # csak az origóig kapott adatot
    assert "Kiegészítés" in report.summary()
    assert ledger.verify()["valid"]

    # Újrafuttatás: nincs új nap, nincs új kiegészítés.
    again, ledger_again = _run(tmp_path, bars, Enrichers(regime=SpyRegime()))
    assert len([r for r in ledger_again.read() if r["type"] == "enrichment"]) == 1
    assert "naprakész" in again.summary()


def test_up_to_date_run_still_reports_a_new_enrichment(tmp_path):
    bars = make_bars(MIN_HISTORY + 30)
    _run(tmp_path, bars, None)  # 0. szintű futás kiegészítés nélkül
    report, _ = _run(tmp_path, bars, Enrichers(regime=SpyRegime()))
    assert "naprakész" in report.summary() and "Kiegészítés: regime" in report.summary()


def test_failing_enricher_does_not_stop_the_others(tmp_path):
    bars = make_bars(MIN_HISTORY + 30)
    report, ledger = _run(tmp_path, bars, Enrichers(regime=SpyRegime(), volatility=BrokenVolatility()))
    enrichment = next(r for r in ledger.read() if r["type"] == "enrichment")
    assert enrichment["regime"]["state"] == "turbulent"
    assert enrichment["vol_model"] is None
    assert "nincs hálózat" in enrichment["errors"]["vol_model"]
    assert "hiba: vol_model" in report.summary()


def test_one_day_realizations_carry_realized_variance(tmp_path):
    bars = make_bars(MIN_HISTORY + 30)
    _, ledger = _run(tmp_path, bars, None, backfill_days=10)
    one_day = [r for r in ledger.read() if r["type"] == "realization" and r["horizon"] == 1]
    assert one_day and all(r["realized_variance"] > 0 for r in one_day)
    assert all("realized_variance" not in r for r in ledger.read() if r["type"] == "realization" and r["horizon"] != 1)
    assert date.fromisoformat(one_day[0]["target_date"]) > date.fromisoformat(one_day[0]["origin_date"])
