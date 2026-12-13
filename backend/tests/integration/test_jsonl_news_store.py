import json
from datetime import date, datetime, timezone

import pytest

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
from app.infrastructure.news.jsonl_news_store import JsonlNewsContextStore
from app.infrastructure.persistence.jsonl_forecast_ledger import GENESIS_HASH

NOW = datetime(2026, 12, 11, 22, 0, 3, tzinfo=timezone.utc)


def _assessment(day: date, status=AssessmentStatus.OK) -> NewsAssessment:
    drivers = (
        NewsItem("US weighs new export limits", NewsSource.YAHOO, NOW, "https://example.org/a", NewsImpact.NEGATIVE),
        NewsItem("8-K: Other Events", NewsSource.SEC, None, None, None),
    )
    content = (
        dict(
            risk_level=RiskLevel.ELEVATED,
            tone=NewsTone.NEGATIVE,
            summary_hu="Exportkorlátozásról szóló hír jelent meg.",
            implication_hu="A kilengés a szokásosnál nagyobb lehet.",
            model="gemini-2.5-flash",
        )
        if status is AssessmentStatus.OK
        else dict(error="teszt-hiba")
    )
    return NewsAssessment(
        "NVDA", day, NOW, status, drivers=drivers,
        upcoming_events=(UpcomingEvent("earnings", date(2026, 12, 19), 8),), **content,
    )


def test_round_trip_and_chain(tmp_path):
    store = JsonlNewsContextStore(tmp_path / "news")
    assert store.history("NVDA") == [] and store.chain_ok("NVDA")
    first = _assessment(date(2026, 12, 10))
    store.append(first)
    store.append(_assessment(date(2026, 12, 11), AssessmentStatus.ERROR))

    history = store.history("nvda")
    assert history[0] == first
    assert history[1].status is AssessmentStatus.ERROR and history[1].error == "teszt-hiba"
    assert store.has("NVDA", date(2026, 12, 11)) and not store.has("NVDA", date(2026, 12, 12))
    assert store.chain_ok("NVDA")

    lines = [json.loads(line) for line in (tmp_path / "news" / "NVDA.jsonl").read_text(encoding="utf-8").splitlines()]
    assert lines[0]["prev_hash"] == GENESIS_HASH and lines[1]["prev_hash"] == lines[0]["hash"]
    assert lines[0]["type"] == "news_assessment"


def test_tampering_breaks_the_chain(tmp_path):
    store = JsonlNewsContextStore(tmp_path)
    store.append(_assessment(date(2026, 12, 10)))
    store.append(_assessment(date(2026, 12, 11)))
    path = tmp_path / "NVDA.jsonl"
    path.write_text(path.read_text(encoding="utf-8").replace('"elevated"', '"low"', 1), encoding="utf-8")
    assert not JsonlNewsContextStore(tmp_path).chain_ok("NVDA")


def test_tickers_are_separate_files_and_validated(tmp_path):
    store = JsonlNewsContextStore(tmp_path)
    store.append(_assessment(date(2026, 12, 10)))
    assert store.history("AMD") == []
    with pytest.raises(ValueError):
        store.history("../ledger/NVDA")


def test_forecast_ledger_directory_is_untouched(tmp_path):
    ledger_dir = tmp_path / "ledger"
    ledger_dir.mkdir()
    JsonlNewsContextStore(tmp_path / "news").append(_assessment(date(2026, 12, 10)))
    assert list(ledger_dir.iterdir()) == []
