"""Use case-ek: a hírnapló kiolvasása a két GET végpont számára (csak olvas).

A válasz alakja a frontenddel egyeztetett API-szerződés: ismeretlen ticker → 404;
ismert ticker értékelés nélkül → `status: "unavailable"`; a legfrissebb értékelés
4 naptári napnál régebbi → `status: "stale"` (a tartalom megmarad, de jelölve).
"""

from __future__ import annotations

import re
from collections.abc import Callable
from datetime import date

from app.domain.entities.news_context import DISCLAIMER_HU, STALE_AFTER_DAYS, AssessmentStatus, NewsAssessment
from app.domain.exceptions import NotFoundError, ValidationError
from app.domain.ports.news import INewsContextStore

TICKER_PATTERN = re.compile(r"^[A-Z0-9.\-]{1,10}$")
HISTORY_DEFAULT = 60
HISTORY_MAX = 250


def _iso(value) -> str | None:
    return value.isoformat() if value is not None else None


def _enum(value) -> str | None:
    return value.value if value is not None else None


class NewsContextQueries:
    def __init__(
        self,
        store: INewsContextStore,
        allowed_tickers: list[str],
        today: Callable[[], date] = date.today,
    ) -> None:
        self._store = store
        self._allowed = tuple(dict.fromkeys(t.upper() for t in allowed_tickers))
        self._today = today

    def _symbol(self, ticker: str) -> str:
        symbol = ticker.upper()
        if not TICKER_PATTERN.match(symbol) or symbol not in self._allowed:
            raise NotFoundError(f"Ehhez a tickerhez nincs hírkörnyezet: {ticker!r}")
        return symbol

    def _latest(self, symbol: str) -> NewsAssessment | None:
        history = self._store.history(symbol)
        return max(history, key=lambda a: (a.as_of, a.generated_at)) if history else None

    def latest(self, ticker: str) -> dict:
        symbol = self._symbol(ticker)
        assessment = self._latest(symbol)
        chain_ok = self._store.chain_ok(symbol)
        if assessment is None:
            return {
                "ticker": symbol,
                "status": AssessmentStatus.UNAVAILABLE.value,
                "as_of": None,
                "generated_at": None,
                "risk_level": None,
                "tone": None,
                "summary_hu": None,
                "implication_hu": None,
                "drivers": [],
                "upcoming_events": [],
                "model": None,
                "chain_ok": chain_ok,
                "disclaimer_hu": DISCLAIMER_HU,
            }
        status = assessment.status
        if (self._today() - assessment.as_of).days > STALE_AFTER_DAYS:
            status = AssessmentStatus.STALE
        return {
            "ticker": symbol,
            "status": status.value,
            "as_of": assessment.as_of.isoformat(),
            "generated_at": assessment.generated_at.isoformat(),
            "risk_level": _enum(assessment.risk_level),
            "tone": _enum(assessment.tone),
            "summary_hu": assessment.summary_hu,
            "implication_hu": assessment.implication_hu,
            "drivers": [
                {
                    "title": item.title,
                    "source": item.source.value,
                    "published_at": _iso(item.published_at),
                    "url": item.url,
                    "impact": _enum(item.impact),
                }
                for item in assessment.drivers
            ],
            "upcoming_events": [
                {"type": e.type, "date": e.day.isoformat(), "days_until": e.days_until}
                for e in assessment.upcoming_events
            ],
            "model": assessment.model,
            "chain_ok": chain_ok,
            "disclaimer_hu": DISCLAIMER_HU,
        }

    def history(self, ticker: str, limit: int = HISTORY_DEFAULT) -> list[dict]:
        symbol = self._symbol(ticker)
        if not 1 <= limit <= HISTORY_MAX:
            raise ValidationError(f"A `limit` 1 és {HISTORY_MAX} közötti egész szám legyen.")
        by_day: dict[date, NewsAssessment] = {}
        for assessment in self._store.history(symbol):
            current = by_day.get(assessment.as_of)
            if current is None or assessment.generated_at >= current.generated_at:
                by_day[assessment.as_of] = assessment
        rows = [by_day[day] for day in sorted(by_day)][-limit:]
        return [
            {"as_of": a.as_of.isoformat(), "status": a.status.value, "risk_level": _enum(a.risk_level), "tone": _enum(a.tone)}
            for a in rows
        ]
