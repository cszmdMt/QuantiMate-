"""Közelgő gyorsjelentés a napi előrejelzési napló kiegészítéséből (`IUpcomingEvents`).

A napi futás 1. szintje (`earnings_adapter.py`) a gyorsjelentés dátumát már beírja a
legfrissebb előrejelzés `enrichment` bejegyzésébe; itt csak kiolvassuk — újabb hálózati
hívás és `quantimate`-import nélkül. A naplót nem módosítja.
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import date

from app.domain.entities.news_context import UpcomingEvent
from app.domain.ports.news import IUpcomingEvents
from app.domain.ports.repositories import IForecastLedger


class ForecastLedgerEvents(IUpcomingEvents):
    def __init__(self, ledger_for: Callable[[str], IForecastLedger]) -> None:
        self._ledger_for = ledger_for

    def upcoming(self, ticker: str, as_of: date) -> list[UpcomingEvent]:
        symbol = ticker.upper()
        records = self._ledger_for(symbol).read()
        enrichments = [r for r in records if r.get("type") == "enrichment" and r.get("ticker", symbol) == symbol]
        if not enrichments:
            return []
        latest = max(enrichments, key=lambda r: (r.get("origin_date") or "", r.get("timestamp") or ""))
        events: dict[date, UpcomingEvent] = {}
        for raw in latest.get("events") or []:
            if raw.get("type") != "earnings" or not raw.get("date"):
                continue
            try:
                day = date.fromisoformat(raw["date"])
            except (TypeError, ValueError):
                continue
            if day > as_of:
                events[day] = UpcomingEvent("earnings", day, (day - as_of).days)
        return [events[day] for day in sorted(events)]
