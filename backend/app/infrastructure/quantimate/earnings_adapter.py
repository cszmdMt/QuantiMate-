"""Gyorsjelentés-naptár a mag `quantimate.data.earnings` moduljával (`IEarningsCalendar`).

1. Elsődleges forrás: a Yahoo eseménynaptára (`fetch_yahoo_earnings`) — a jövőbeli
   bejelentés dátuma, ha már ki van írva (`source = "yahoo"`).
2. Tartalék: a SEC EDGAR múltbeli 8-K Item 2.02 bejelentéseiből (`fetch_edgar_earnings`)
   a negyedéves ütem mediánjával BECSÜLT dátum (`source = "estimate"`) — ezt a felület
   becslésként jelöli. A SEC azonosítható User-Agentet kér: a `SEC_CONTACT_EMAIL`
   környezeti változót a napi feladat a `.env`-ből tölti be.

A mag jelenleg csak az NVDA-t ismeri (rögzített CIK), más tickerre nincs esemény.
A `quantimate` importja lusta (függvényen belül).
"""

from __future__ import annotations

import os

import statistics
from datetime import date, timedelta
from pathlib import Path

from app.domain.entities.daily_forecast import EarningsEvent
from app.domain.ports.providers import IEarningsCalendar

MIN_GAP_DAYS = 60     # rövidebb köz: előzetes/figyelmeztető bejelentés, nem rendes negyedév
MAX_GAP_DAYS = 120


def estimate_next_from_history(announce_dates: list[date], as_of: date) -> date | None:
    """A következő rendes bejelentés becslése a legutóbbi negyedéves közök mediánjával."""
    past = sorted({d for d in announce_dates if d <= as_of})
    recent = past[-9:]  # legfeljebb az utolsó 8 köz
    gaps = [(b - a).days for a, b in zip(recent, recent[1:])]
    gaps = [gap for gap in gaps if MIN_GAP_DAYS <= gap <= MAX_GAP_DAYS]
    if len(gaps) < 3:
        return None
    step = round(statistics.median(gaps))
    candidate = past[-1] + timedelta(days=step)
    while candidate <= as_of:
        candidate += timedelta(days=step)
    return candidate


class EarningsCalendar(IEarningsCalendar):
    def __init__(self, data_dir: Path, supported: tuple[str, ...] = ("NVDA",)) -> None:
        self._data_dir = data_dir
        self._supported = supported

    def next_event(self, ticker: str, as_of: date) -> EarningsEvent | None:
        if ticker.upper() not in self._supported:
            return None
        upcoming = self._from_yahoo(as_of)
        if upcoming:
            return EarningsEvent(upcoming, (upcoming - as_of).days, "yahoo")
        estimated = self._from_sec(as_of)
        if estimated:
            return EarningsEvent(estimated, (estimated - as_of).days, "estimate")
        return None

    def _from_yahoo(self, as_of: date) -> date | None:
        from quantimate.data.earnings import fetch_yahoo_earnings

        try:
            frame = fetch_yahoo_earnings(cache_file=self._data_dir / "yahoo_earnings_NVDA.json")
        except Exception:  # noqa: BLE001 — a Yahoo nem hivatalos felület; hiba esetén a SEC-becslés jön
            return None
        future = sorted(day.date() for day in frame["yahoo_date"] if day.date() > as_of)
        return future[0] if future else None

    def _from_sec(self, as_of: date) -> date | None:
        # A SEC-lekérdezéshez kapcsolati e-mail kell; ha a felhasználó (a telepítő varázslójában)
        # kihagyta, az nem hiba — egyszerűen nincs becsült dátum.
        if not os.environ.get("SEC_CONTACT_EMAIL", "").strip():
            return None
        from quantimate.data.earnings import fetch_edgar_earnings

        frame = fetch_edgar_earnings(cache_dir=self._data_dir / "edgar_cache")
        return estimate_next_from_history([day.date() for day in frame["announce_date"]], as_of)
