"""NYSE kereskedési naptár (teljes napos zárások) — tiszta Python.

A szabályok: Újév, Martin Luther King-nap, Elnökök napja, Nagypéntek,
Memorial Day, Juneteenth (2022-től), Függetlenség napja, Munka ünnepe,
Hálaadás, Karácsony. Hétvégére eső ünnep: szombat → péntek, vasárnap →
hétfő (kivétel: szombatra eső újév előtti pénteken nyitva van a tőzsde).

Rendkívüli, előre nem ismert zárásokat (pl. nemzeti gyásznap) nem ismer —
a napi feladat ezért a tényleges árfolyamsorból dönti el, melyik nap volt
kereskedés; a naptár csak a következő kereskedési nap *becslésére* kell.
"""

from __future__ import annotations

from datetime import date, timedelta
from functools import lru_cache


def _nth_weekday(year: int, month: int, weekday: int, n: int) -> date:
    first = date(year, month, 1)
    offset = (weekday - first.weekday()) % 7
    return first + timedelta(days=offset + 7 * (n - 1))


def _last_weekday(year: int, month: int, weekday: int) -> date:
    next_month = date(year + (month == 12), month % 12 + 1, 1)
    last = next_month - timedelta(days=1)
    return last - timedelta(days=(last.weekday() - weekday) % 7)


def _easter(year: int) -> date:
    """Húsvétvasárnap (anonim Gergely-naptári algoritmus)."""
    a = year % 19
    b, c = divmod(year, 100)
    d, e = divmod(b, 4)
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = divmod(c, 4)
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    month, day = divmod(h + l - 7 * m + 114, 31)
    return date(year, month, day + 1)


def _observed(day: date, *, allow_friday: bool = True) -> date | None:
    if day.weekday() == 5:  # szombat
        return day - timedelta(days=1) if allow_friday else None
    if day.weekday() == 6:  # vasárnap
        return day + timedelta(days=1)
    return day


@lru_cache(maxsize=64)
def nyse_holidays(year: int) -> frozenset[date]:
    days = [
        _observed(date(year, 1, 1), allow_friday=False),
        _nth_weekday(year, 1, 0, 3),
        _nth_weekday(year, 2, 0, 3),
        _easter(year) - timedelta(days=2),
        _last_weekday(year, 5, 0),
        _observed(date(year, 6, 19)) if year >= 2022 else None,
        _observed(date(year, 7, 4)),
        _nth_weekday(year, 9, 0, 1),
        _nth_weekday(year, 11, 3, 4),
        _observed(date(year, 12, 25)),
    ]
    # A következő évi újév szombatra esése nem hoz pénteki zárást (NYSE-szabály).
    return frozenset(d for d in days if d is not None)


def is_trading_day(day: date) -> bool:
    return day.weekday() < 5 and day not in nyse_holidays(day.year)


def next_trading_day(day: date, steps: int = 1) -> date:
    """A `steps`-edik kereskedési nap `day` után (a `day` maga nem számít)."""
    current = day
    remaining = steps
    while remaining > 0:
        current += timedelta(days=1)
        if is_trading_day(current):
            remaining -= 1
    return current
