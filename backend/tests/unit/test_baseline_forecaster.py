"""A 0. szintű előrejelző tesztjei determinisztikus TESZT-sorozaton (nem piaci adat)."""

import math
from datetime import date, timedelta

import pytest

from app.domain.entities.daily_forecast import DailyBar
from app.domain.exceptions import DataUnavailableError
from app.domain.services.baseline_forecaster import (
    AciState,
    BaselineForecaster,
    aci_update,
    population_stability_index,
    quantile,
)
from app.domain.value_objects.trading_calendar import is_trading_day


def trading_days(start: date, count: int) -> list[date]:
    days, current = [], start
    while len(days) < count:
        if is_trading_day(current):
            days.append(current)
        current += timedelta(days=1)
    return days


def make_bars(count: int = 400) -> list[DailyBar]:
    """Determinisztikus, ingadozó tesztsorozat (két szinusz keveréke)."""
    bars, close = [], 100.0
    for i, day in enumerate(trading_days(date(2024, 1, 2), count)):
        move = 0.012 * math.sin(i * 0.7) + 0.008 * math.sin(i * 2.3 + 1)
        open_ = close * math.exp(0.002 * math.sin(i * 1.9))
        new_close = close * math.exp(move)
        high = max(open_, new_close) * (1 + 0.004 + 0.002 * abs(math.sin(i)))
        low = min(open_, new_close) * (1 - 0.004 - 0.002 * abs(math.cos(i)))
        bars.append(DailyBar(day, open_, high, low, new_close))
        close = new_close
    return bars


def test_quantile_matches_linear_interpolation():
    values = [1.0, 2.0, 3.0, 4.0]
    assert quantile(values, 0.0) == 1.0
    assert quantile(values, 1.0) == 4.0
    assert quantile(values, 0.5) == pytest.approx(2.5)


def test_forecast_shape_and_naive_median():
    bars = make_bars()
    forecast = BaselineForecaster().forecast("TEST", bars, AciState())
    assert forecast.origin_date == bars[-1].day
    assert [h.horizon for h in forecast.horizons] == [1, 5, 21]
    for h in forecast.horizons:
        assert h.log_quantiles[0.5] == 0.0
        assert h.log_band90[0] < h.log_band50[0] < 0 < h.log_band50[1] < h.log_band90[1]
        assert h.target_date > forecast.origin_date
    assert forecast.horizons[0].calibrated and not forecast.horizons[1].calibrated
    # a horizont skálája √h szerint nő (a sáv szélessége az empirikus z-eloszlástól is függ)
    for h in forecast.horizons:
        assert h.sigma == pytest.approx(forecast.sigma_daily * math.sqrt(h.horizon))


def test_forecast_depends_only_on_bars_up_to_origin():
    bars = make_bars(420)
    origin = 380
    a = BaselineForecaster().forecast("TEST", bars[: origin + 1], AciState())
    b = BaselineForecaster().forecast("TEST", bars[: origin + 1] + [], AciState())
    assert a == b
    later = BaselineForecaster().forecast("TEST", bars, AciState())
    assert later.origin_date != a.origin_date


def test_aci_widens_band_after_misses_and_narrows_after_hits():
    assert aci_update(0.10, 0.9, outside=True) < 0.10   # kisebb α → szélesebb sáv
    assert aci_update(0.10, 0.9, outside=False) > 0.10
    assert aci_update(0.005, 0.9, outside=True) == 0.005  # alsó korlát
    narrow = BaselineForecaster().forecast("TEST", make_bars(), AciState(alpha90=0.3))
    wide = BaselineForecaster().forecast("TEST", make_bars(), AciState(alpha90=0.02))
    assert (wide.horizons[0].log_band90[1] - wide.horizons[0].log_band90[0]) > (
        narrow.horizons[0].log_band90[1] - narrow.horizons[0].log_band90[0]
    )


def test_psi_zero_for_identical_distributions_and_none_for_small_samples():
    sample = [math.sin(i) for i in range(500)]
    assert population_stability_index(sample, sample) == pytest.approx(0.0, abs=1e-9)
    assert population_stability_index(sample[:10], sample) is None


def test_too_short_history_is_rejected():
    with pytest.raises(DataUnavailableError):
        BaselineForecaster().forecast("TEST", make_bars(100), AciState())
