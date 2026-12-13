from datetime import date, datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.domain.entities.news_context import (
    DISCLAIMER_HU,
    AssessmentStatus,
    NewsAssessment,
    NewsImpact,
    NewsItem,
    NewsSource,
    NewsTone,
    RiskLevel,
    UpcomingEvent,
)
from app.infrastructure.config.settings import Settings
from app.infrastructure.news.jsonl_news_store import JsonlNewsContextStore
from app.main import create_app

CONTRACT_KEYS = {
    "ticker", "status", "as_of", "generated_at", "risk_level", "tone", "summary_hu", "implication_hu",
    "drivers", "upcoming_events", "model", "chain_ok", "disclaimer_hu",
}
TODAY = date.today()


@pytest.fixture()
def news_dir(tmp_path):
    return tmp_path / "news"


@pytest.fixture()
def client(results_dir, tmp_path, news_dir):
    settings = Settings(
        results_dir=results_dir,
        data_dir=tmp_path / "data",
        storage_dir=tmp_path,
        quantimate_dir=tmp_path / "pkg",
        database_file=tmp_path / "test.sqlite",
        ledger_dir=tmp_path / "ledger",
        news_dir=news_dir,
        tickers=["NVDA", "AMD", "MSFT"],
    )
    with TestClient(create_app(settings)) as test_client:
        yield test_client


def _generated(day: date) -> datetime:
    return datetime(day.year, day.month, day.day, 22, 0, 3, tzinfo=timezone.utc)


def _ok(day: date, risk=RiskLevel.ELEVATED, tone=NewsTone.NEGATIVE) -> NewsAssessment:
    return NewsAssessment(
        "NVDA", day, _generated(day), AssessmentStatus.OK,
        risk_level=risk, tone=tone,
        summary_hu="Az elmúlt két napban három negatív hír jelent meg.",
        implication_hu="A következő napokban a kilengés a szokásosnál nagyobb lehet.",
        drivers=(
            NewsItem(
                "US weighs new export limits on AI chips", NewsSource.YAHOO,
                datetime(2026, 12, 11, 14, 20, tzinfo=timezone.utc), "https://example.org/a", NewsImpact.NEGATIVE,
            ),
        ),
        upcoming_events=(UpcomingEvent("earnings", day + timedelta(days=6), 6),),
        model="gemini-2.5-flash",
    )


def test_unknown_ticker_is_404(client):
    for path in ("/api/v1/news-context/TSLA", "/api/v1/news-context/TSLA/history"):
        response = client.get(path)
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "not_found"


def test_known_ticker_without_assessment_is_unavailable(client):
    response = client.get("/api/v1/news-context/AMD")
    assert response.status_code == 200
    body = response.json()
    assert set(body) == CONTRACT_KEYS
    assert body["status"] == "unavailable"
    assert body["drivers"] == [] and body["upcoming_events"] == []
    assert all(body[k] is None for k in ("as_of", "generated_at", "risk_level", "tone", "summary_hu", "implication_hu", "model"))
    assert body["chain_ok"] is True and body["disclaimer_hu"] == DISCLAIMER_HU


def test_ok_assessment_matches_the_contract(client, news_dir):
    day = TODAY - timedelta(days=1)
    JsonlNewsContextStore(news_dir).append(_ok(day))
    body = client.get("/api/v1/news-context/nvda").json()
    assert set(body) == CONTRACT_KEYS
    assert body["ticker"] == "NVDA" and body["status"] == "ok"
    assert body["as_of"] == day.isoformat()
    assert body["generated_at"] == _generated(day).isoformat()
    assert body["risk_level"] == "elevated" and body["tone"] == "negative"
    assert body["drivers"] == [
        {
            "title": "US weighs new export limits on AI chips",
            "source": "yahoo",
            "published_at": "2026-12-11T14:20:00+00:00",
            "url": "https://example.org/a",
            "impact": "negative",
        }
    ]
    assert body["upcoming_events"] == [{"type": "earnings", "date": (day + timedelta(days=6)).isoformat(), "days_until": 6}]
    assert body["model"] == "gemini-2.5-flash" and body["chain_ok"] is True


def test_no_api_key_keeps_news_and_events(client, news_dir):
    day = TODAY
    JsonlNewsContextStore(news_dir).append(
        NewsAssessment(
            "MSFT", day, _generated(day), AssessmentStatus.NO_API_KEY,
            drivers=(NewsItem("8-K: Results of Operations", NewsSource.SEC, None, "https://www.sec.gov/x"),),
            upcoming_events=(UpcomingEvent("earnings", day + timedelta(days=3), 3),),
        )
    )
    body = client.get("/api/v1/news-context/MSFT").json()
    assert body["status"] == "no_api_key"
    assert body["risk_level"] is None and body["summary_hu"] is None and body["model"] is None
    assert body["drivers"][0]["source"] == "sec" and body["drivers"][0]["impact"] is None
    assert body["upcoming_events"][0]["days_until"] == 3


def test_old_assessment_is_stale(client, news_dir):
    JsonlNewsContextStore(news_dir).append(_ok(TODAY - timedelta(days=5)))
    body = client.get("/api/v1/news-context/NVDA").json()
    assert body["status"] == "stale" and body["risk_level"] == "elevated"


def test_history_order_and_limit(client, news_dir):
    store = JsonlNewsContextStore(news_dir)
    days = [TODAY - timedelta(days=n) for n in (3, 2, 1)]
    store.append(_ok(days[0], RiskLevel.NORMAL, NewsTone.NEUTRAL))
    store.append(NewsAssessment("NVDA", days[1], _generated(days[1]), AssessmentStatus.ERROR, error="x"))
    store.append(_ok(days[2]))

    rows = client.get("/api/v1/news-context/NVDA/history").json()
    assert rows == [
        {"as_of": days[0].isoformat(), "status": "ok", "risk_level": "normal", "tone": "neutral"},
        {"as_of": days[1].isoformat(), "status": "error", "risk_level": None, "tone": None},
        {"as_of": days[2].isoformat(), "status": "ok", "risk_level": "elevated", "tone": "negative"},
    ]
    limited = client.get("/api/v1/news-context/NVDA/history?limit=2").json()
    assert [r["as_of"] for r in limited] == [days[1].isoformat(), days[2].isoformat()]
    assert client.get("/api/v1/news-context/AMD/history").json() == []
    assert client.get("/api/v1/news-context/NVDA/history?limit=0").status_code == 422
    assert client.get("/api/v1/news-context/NVDA/history?limit=251").status_code == 422
