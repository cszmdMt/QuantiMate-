"""Közös teszt-segédek: determinisztikus TESZT-árfolyamsor (nem piaci adat)."""

import math
from datetime import date, timedelta

from app.domain.entities.daily_forecast import DailyBar
from app.domain.value_objects.trading_calendar import is_trading_day


def trading_days(start: date, count: int) -> list[date]:
    days, current = [], start
    while len(days) < count:
        if is_trading_day(current):
            days.append(current)
        current += timedelta(days=1)
    return days


def make_bars(count: int = 400, start: date = date(2024, 1, 2)) -> list[DailyBar]:
    bars, close = [], 100.0
    for i, day in enumerate(trading_days(start, count)):
        move = 0.012 * math.sin(i * 0.7) + 0.008 * math.sin(i * 2.3 + 1)
        open_ = close * math.exp(0.002 * math.sin(i * 1.9))
        new_close = close * math.exp(move)
        high = max(open_, new_close) * (1 + 0.004 + 0.002 * abs(math.sin(i)))
        low = min(open_, new_close) * (1 - 0.004 - 0.002 * abs(math.cos(i)))
        bars.append(DailyBar(day, open_, high, low, new_close))
        close = new_close
    return bars
