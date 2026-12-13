from datetime import date, datetime, timedelta, timezone

import pytest

from app.application.use_cases.read_news_context import NewsContextQueries
from app.domain.entities.news_context import (
    DISCLAIMER_HU,
    AssessmentStatus,
    NewsAssessment,
    NewsItem,
    NewsSource,
    NewsTone,
    RiskLevel,
)
from app.domain.exceptions import NotFoundError, ValidationError
from app.domain.ports.news import INewsContextStore


class MemoryStore(INewsContextStore):
    def __init__(self, items=(), chain=True):
        self.items = list(items)
        self.chain = chain

    def history(self, ticker):
        return [a for a in self.items if a.ticker == ticker.upper()]

    def has(self, ticker, as_of):
        return any(a.as_of == as_of for a in self.history(ticker))

    def append(self, assessment):
        self.items.append(assessment)

    def chain_ok(self, ticker):
        return self.chain


def _ok(day: date, risk=RiskLevel.NORMAL) -> NewsAssessment:
    return NewsAssessment(
        "NVDA", day, datetime(day.year, day.month, day.day, 22, tzinfo=timezone.utc), AssessmentStatus.OK,
        risk_level=risk, tone=NewsTone.NEUTRAL, summary_hu="Nem jelent meg lényeges hír.",
        implication_hu="A kilengés a szokásos mértékű lehet.", model="gemini-2.5-flash",
        drivers=(NewsItem("A headline", NewsSource.YAHOO, None),),
    )


def _queries(store, today=date(2026, 12, 13)):
    return NewsContextQueries(store, ["NVDA", "AMD"], today=lambda: today)


def test_unknown_ticker_is_not_found():
    with pytest.raises(NotFoundError):
        _queries(MemoryStore()).latest("TSLA")
    with pytest.raises(NotFoundError):
        _queries(MemoryStore()).history("../x")


def test_known_ticker_without_assessment_is_unavailable():
    body = _queries(MemoryStore()).latest("amd")
    assert body["status"] == "unavailable" and body["ticker"] == "AMD"
    assert body["drivers"] == [] and body["risk_level"] is None and body["as_of"] is None
    assert body["disclaimer_hu"] == DISCLAIMER_HU and body["chain_ok"] is True


def test_latest_returns_the_newest_assessment():
    store = MemoryStore([_ok(date(2026, 12, 11), RiskLevel.ELEVATED), _ok(date(2026, 12, 10))])
    body = _queries(store).latest("NVDA")
    assert body["status"] == "ok" and body["as_of"] == "2026-12-11" and body["risk_level"] == "elevated"
    assert body["drivers"][0] == {"title": "A headline", "source": "yahoo", "published_at": None, "url": None, "impact": None}


def test_old_assessment_is_stale_but_keeps_content():
    store = MemoryStore([_ok(date(2026, 12, 8))])
    assert _queries(store, today=date(2026, 12, 12)).latest("NVDA")["status"] == "ok"   # 4 nap
    body = _queries(store, today=date(2026, 12, 13)).latest("NVDA")                      # 5 nap
    assert body["status"] == "stale" and body["risk_level"] == "normal"


def test_broken_chain_is_reported():
    assert _queries(MemoryStore([_ok(date(2026, 12, 11))], chain=False)).latest("NVDA")["chain_ok"] is False


def test_history_is_oldest_first_and_limited():
    start = date(2026, 9, 1)
    store = MemoryStore([_ok(start + timedelta(days=i)) for i in reversed(range(70))])
    rows = _queries(store).history("NVDA")
    assert len(rows) == 60
    assert rows[0]["as_of"] < rows[-1]["as_of"]
    assert rows[-1] == {"as_of": (start + timedelta(days=69)).isoformat(), "status": "ok", "risk_level": "normal", "tone": "neutral"}
    assert [r["as_of"] for r in _queries(store).history("NVDA", limit=2)] == [
        (start + timedelta(days=68)).isoformat(), (start + timedelta(days=69)).isoformat()
    ]


@pytest.mark.parametrize("limit", [0, 251])
def test_history_limit_bounds(limit):
    with pytest.raises(ValidationError):
        _queries(MemoryStore()).history("NVDA", limit=limit)
