"""Hash-láncolt hírnapló: `storage/news/<TICKER>.jsonl` (`INewsContextStore`).

A láncolást (kanonikus JSON → SHA-256, `prev_hash` a genesistől) a meglévő
`JsonlForecastLedger` végzi — kompozícióval, külön fájlban, így az előrejelzési
napló (`storage/ledger/`) formátuma és működése érintetlen marad.
"""

from __future__ import annotations

import re
from datetime import date, datetime
from pathlib import Path

from app.domain.entities.news_context import (
    AssessmentStatus,
    NewsAssessment,
    NewsImpact,
    NewsItem,
    NewsSource,
    NewsTone,
    RiskLevel,
    UpcomingEvent,
)
from app.domain.ports.news import INewsContextStore
from app.infrastructure.persistence.jsonl_forecast_ledger import JsonlForecastLedger

RECORD_TYPE = "news_assessment"
SCHEMA_VERSION = 1
TICKER_PATTERN = re.compile(r"^[A-Z0-9.\-]{1,10}$")


def _iso(value: datetime | date | None) -> str | None:
    return value.isoformat() if value is not None else None


def item_to_dict(item: NewsItem) -> dict:
    return {
        "title": item.title,
        "source": item.source.value,
        "published_at": _iso(item.published_at),
        "url": item.url,
        "impact": item.impact.value if item.impact else None,
    }


def item_from_dict(raw: dict) -> NewsItem:
    published = raw.get("published_at")
    return NewsItem(
        title=raw["title"],
        source=NewsSource(raw["source"]),
        published_at=datetime.fromisoformat(published) if published else None,
        url=raw.get("url"),
        impact=NewsImpact(raw["impact"]) if raw.get("impact") else None,
    )


def assessment_to_record(assessment: NewsAssessment) -> dict:
    return {
        "type": RECORD_TYPE,
        "schema": SCHEMA_VERSION,
        "ticker": assessment.ticker,
        "as_of": assessment.as_of.isoformat(),
        "generated_at": assessment.generated_at.isoformat(),
        "status": assessment.status.value,
        "risk_level": assessment.risk_level.value if assessment.risk_level else None,
        "tone": assessment.tone.value if assessment.tone else None,
        "summary_hu": assessment.summary_hu,
        "implication_hu": assessment.implication_hu,
        "drivers": [item_to_dict(item) for item in assessment.drivers],
        "upcoming_events": [
            {"type": e.type, "date": e.day.isoformat(), "days_until": e.days_until} for e in assessment.upcoming_events
        ],
        "model": assessment.model,
        "error": assessment.error,
    }


def assessment_from_record(record: dict) -> NewsAssessment:
    return NewsAssessment(
        ticker=record["ticker"],
        as_of=date.fromisoformat(record["as_of"]),
        generated_at=datetime.fromisoformat(record["generated_at"]),
        status=AssessmentStatus(record["status"]),
        risk_level=RiskLevel(record["risk_level"]) if record.get("risk_level") else None,
        tone=NewsTone(record["tone"]) if record.get("tone") else None,
        summary_hu=record.get("summary_hu"),
        implication_hu=record.get("implication_hu"),
        drivers=tuple(item_from_dict(d) for d in record.get("drivers") or []),
        upcoming_events=tuple(
            UpcomingEvent(e["type"], date.fromisoformat(e["date"]), e["days_until"]) for e in record.get("upcoming_events") or []
        ),
        model=record.get("model"),
        error=record.get("error"),
    )


class JsonlNewsContextStore(INewsContextStore):
    def __init__(self, directory: Path) -> None:
        self._directory = directory
        self._chains: dict[str, JsonlForecastLedger] = {}

    def _chain(self, ticker: str) -> JsonlForecastLedger:
        symbol = ticker.upper()
        if not TICKER_PATTERN.match(symbol):
            raise ValueError(f"Érvénytelen ticker: {ticker!r}")
        if symbol not in self._chains:
            self._chains[symbol] = JsonlForecastLedger(self._directory / f"{symbol}.jsonl")
        return self._chains[symbol]

    def _records(self, ticker: str) -> list[dict]:
        return [r for r in self._chain(ticker).read() if r.get("type") == RECORD_TYPE]

    def history(self, ticker: str) -> list[NewsAssessment]:
        return [assessment_from_record(r) for r in self._records(ticker)]

    def has(self, ticker: str, as_of: date) -> bool:
        day = as_of.isoformat()
        return any(r.get("as_of") == day for r in self._records(ticker))

    def append(self, assessment: NewsAssessment) -> None:
        self._chain(assessment.ticker).append(assessment_to_record(assessment))

    def chain_ok(self, ticker: str) -> bool:
        return bool(self._chain(ticker).verify()["valid"])
