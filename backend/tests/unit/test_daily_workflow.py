from datetime import datetime, timedelta, timezone

import pytest

from app.application.services.daily_workflow import MIN_HISTORY, DailyWorkflow
from app.domain.exceptions import DataUnavailableError
from app.infrastructure.persistence.jsonl_forecast_ledger import JsonlForecastLedger
from tests.helpers import make_bars


class FakeProvider:
    """A lezárt napok közül annyit ad vissza, amennyit a teszt „eltelt időként” beállít."""

    def __init__(self, bars, visible):
        self.bars = bars
        self.visible = visible

    def completed_bars(self, ticker, now):
        return self.bars[: self.visible]


class SpyForecaster:
    """A valódi előrejelzőt hívja, de rögzíti, milyen utolsó napot kapott."""

    def __init__(self):
        from app.domain.services.baseline_forecaster import BaselineForecaster

        self.inner = BaselineForecaster()
        self.last_days = []

    def forecast(self, ticker, bars, aci):
        self.last_days.append(bars[-1].day)
        return self.inner.forecast(ticker, bars, aci)


def clock(year, month, day, hour, minute=0):
    return lambda: datetime(year, month, day, hour, minute, tzinfo=timezone.utc)


@pytest.fixture()
def bars():
    return make_bars(MIN_HISTORY + 40)


def test_first_run_writes_one_live_prediction(tmp_path, bars):
    provider = FakeProvider(bars, MIN_HISTORY + 10)
    ledger = JsonlForecastLedger(tmp_path / "NVDA.jsonl")
    last_day = bars[MIN_HISTORY + 9].day
    # Az origó-nap este (New York-i idő szerint még a következő nyitás előtt).
    report = DailyWorkflow(provider, ledger, clock=clock(last_day.year, last_day.month, last_day.day, 23)).run("NVDA")
    assert report.predictions == [(last_day.isoformat(), "live")]
    assert ledger.verify()["valid"]

    again = DailyWorkflow(provider, ledger, clock=clock(last_day.year, last_day.month, last_day.day, 23, 30)).run("NVDA")
    assert again.predictions == [] and again.realizations == 0  # idempotens


def test_missed_days_are_caught_up_and_realized(tmp_path, bars):
    ledger = JsonlForecastLedger(tmp_path / "NVDA.jsonl")
    first_day = bars[MIN_HISTORY + 9].day
    DailyWorkflow(FakeProvider(bars, MIN_HISTORY + 10), ledger, clock=clock(first_day.year, first_day.month, first_day.day, 23)).run("NVDA")

    # Három nap kimaradt; a futás a negyedik nap nyitása UTÁN történik → minden pótlás `catchup`.
    later = bars[MIN_HISTORY + 13].day
    after_open = datetime(later.year, later.month, later.day, 18, tzinfo=timezone.utc) + timedelta(days=1)
    report = DailyWorkflow(FakeProvider(bars, MIN_HISTORY + 14), ledger, clock=lambda: after_open).run("NVDA")
    assert [mode for _, mode in report.predictions] == ["catchup"] * 4
    assert report.realizations >= 4  # az eddigi 1 napos célok lezárultak
    realizations = [r for r in ledger.read() if r["type"] == "realization"]
    assert all(r["horizon"] in (1, 5, 21) for r in realizations)
    assert ledger.verify()["valid"]


def test_backfill_has_no_lookahead(tmp_path, bars):
    ledger = JsonlForecastLedger(tmp_path / "NVDA.jsonl")
    spy = SpyForecaster()
    provider = FakeProvider(bars, len(bars))
    last = bars[-1].day
    report = DailyWorkflow(provider, ledger, forecaster=spy, clock=clock(last.year, last.month, last.day, 23)).run("NVDA", backfill_days=30)

    modes = [mode for _, mode in report.predictions]
    assert modes == ["backfill"] * 30 + ["live"]
    # Minden előrejelzés pontosan az origó-napig kapott adatot.
    assert [d.isoformat() for d in spy.last_days] == [origin for origin, _ in report.predictions]
    # Egy visszamérés célnapja sosem későbbi, mint a felírása UTÁN következő előrejelzés origója.
    records = ledger.read()
    for position, record in enumerate(records):
        if record["type"] != "realization":
            continue
        following = next((r for r in records[position + 1:] if r["type"] == "prediction"), None)
        if following:
            assert record["target_date"] <= following["origin_date"]
    assert ledger.verify()["valid"]


def test_aci_state_comes_only_from_realized_one_day_outcomes(tmp_path, bars):
    ledger = JsonlForecastLedger(tmp_path / "NVDA.jsonl")
    last = bars[-1].day
    DailyWorkflow(FakeProvider(bars, len(bars)), ledger, clock=clock(last.year, last.month, last.day, 23)).run("NVDA", backfill_days=20)
    predictions = [r for r in ledger.read() if r["type"] == "prediction"]
    assert predictions[0]["aci"] == {"alpha90": 0.10, "alpha50": 0.50}
    assert predictions[-1]["aci"] != predictions[0]["aci"]


def test_too_short_history_raises(tmp_path):
    with pytest.raises(DataUnavailableError):
        DailyWorkflow(FakeProvider(make_bars(50), 50), JsonlForecastLedger(tmp_path / "x.jsonl")).run("NVDA")
