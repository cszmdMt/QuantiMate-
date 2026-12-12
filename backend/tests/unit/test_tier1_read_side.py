from datetime import datetime, timezone

import pytest

from app.application.services.daily_workflow import MIN_HISTORY, DailyWorkflow, Enrichers
from app.application.use_cases.read_daily_forecast import DailyForecastQueries
from app.domain.entities.daily_forecast import EarningsEvent, RegimeReading, VolatilityModelForecast
from app.infrastructure.persistence.jsonl_forecast_ledger import JsonlForecastLedger
from tests.helpers import make_bars


class Provider:
    def __init__(self, bars):
        self.bars = bars

    def completed_bars(self, ticker, now):
        return self.bars


class Regime:
    def estimate(self, ticker, bars):
        return RegimeReading("trend_down", "Csökkenő tendencia", 0.74)


class Earnings:
    def next_event(self, ticker, as_of):
        return EarningsEvent(as_of.replace(year=as_of.year + 1), 365, "estimate")


class Volatility:
    def forecast(self, ticker, bars):
        return VolatilityModelForecast(0.02, "lgbm-test", bars[-1].day)


def _workflow(tmp_path, bars):
    last = bars[-1].day
    return DailyWorkflow(
        Provider(bars),
        JsonlForecastLedger(tmp_path / "NVDA.jsonl"),
        clock=lambda: datetime(last.year, last.month, last.day, 23, tzinfo=timezone.utc),
        enrichers=Enrichers(regime=Regime(), earnings=Earnings(), volatility=Volatility()),
    )


def _queries(tmp_path, meta=None):
    return DailyForecastQueries(lambda t: JsonlForecastLedger(tmp_path / f"{t}.jsonl"), ["NVDA"], model_meta_for=lambda t: meta)


def test_briefing_carries_regime_events_and_model_volatility(tmp_path):
    bars = make_bars(MIN_HISTORY + 30)
    _workflow(tmp_path, bars).run("NVDA", backfill_days=5)
    brief = _queries(tmp_path, {"validation_qlike": {"model": 0.5, "ewma": 0.7}}).briefing("NVDA")
    assert brief["regime"] == {"state": "trend_down", "label": "Csökkenő tendencia", "probability": 0.74}
    assert brief["events"][0]["source"] == "estimate"
    assert brief["volatility"]["model"]["sigma"] == pytest.approx(0.02)
    assert brief["volatility"]["model"]["validation_qlike"] == {"model": 0.5, "ewma": 0.7}


def test_live_volatility_evaluation_compares_on_the_same_days(tmp_path):
    bars = make_bars(MIN_HISTORY + 40)
    # Első nap: előrejelzés + kiegészítés; később két új nap → az első lezárul.
    _workflow(tmp_path, bars[:-2]).run("NVDA")
    _workflow(tmp_path, bars).run("NVDA")
    evaluation = _queries(tmp_path).ledger_status("NVDA")["volatility_evaluation"]
    assert evaluation["n"] >= 1
    assert evaluation["qlike_model"] >= 0 and evaluation["qlike_ewma"] >= 0
    assert 0 <= evaluation["model_better_share"] <= 1


def test_without_enrichment_the_fields_are_empty(tmp_path):
    bars = make_bars(MIN_HISTORY + 30)
    last = bars[-1].day
    DailyWorkflow(
        Provider(bars), JsonlForecastLedger(tmp_path / "NVDA.jsonl"),
        clock=lambda: datetime(last.year, last.month, last.day, 23, tzinfo=timezone.utc),
    ).run("NVDA")
    brief = _queries(tmp_path).briefing("NVDA")
    assert brief["regime"] is None and brief["events"] == [] and brief["volatility"]["model"] is None
    assert _queries(tmp_path).ledger_status("NVDA")["volatility_evaluation"]["n"] == 0
