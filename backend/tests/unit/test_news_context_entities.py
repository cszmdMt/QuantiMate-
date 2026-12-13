from datetime import date, datetime, timezone

import pytest

from app.domain.entities.news_context import (
    MAX_DRIVERS,
    MAX_IMPLICATION_CHARS,
    MAX_SUMMARY_CHARS,
    AssessmentStatus,
    InvalidLlmResponse,
    NewsAssessment,
    NewsImpact,
    NewsItem,
    NewsSource,
    NewsTone,
    RiskLevel,
    UpcomingEvent,
    contains_direction,
    verdict_from_llm,
)

NOW = datetime(2026, 12, 11, 22, 0, tzinfo=timezone.utc)


def _item(i: int = 0) -> NewsItem:
    return NewsItem(f"Headline {i}", NewsSource.YAHOO, NOW, f"https://example.org/{i}")


def _ok(**overrides) -> NewsAssessment:
    values = dict(
        ticker="nvda",
        as_of=date(2026, 12, 11),
        generated_at=NOW,
        status=AssessmentStatus.OK,
        risk_level=RiskLevel.ELEVATED,
        tone=NewsTone.NEGATIVE,
        summary_hu="Két negatív hír jelent meg.",
        implication_hu="A kilengés a szokásosnál nagyobb lehet.",
        model="gemini-2.5-flash",
    )
    values.update(overrides)
    return NewsAssessment(**values)


def test_ok_assessment_normalises_ticker_and_caps_drivers():
    assessment = _ok(drivers=tuple(_item(i) for i in range(12)))
    assert assessment.ticker == "NVDA"
    assert len(assessment.drivers) == MAX_DRIVERS


def test_ok_assessment_requires_every_content_field():
    with pytest.raises(ValueError, match="tone"):
        _ok(tone=None)


@pytest.mark.parametrize("status", [AssessmentStatus.NO_API_KEY, AssessmentStatus.ERROR])
def test_non_ok_status_carries_no_invented_assessment(status):
    plain = NewsAssessment("AMD", date(2026, 12, 11), NOW, status, drivers=(_item(),))
    assert plain.risk_level is None and plain.summary_hu is None
    with pytest.raises(ValueError):
        NewsAssessment("AMD", date(2026, 12, 11), NOW, status, risk_level=RiskLevel.NORMAL)


@pytest.mark.parametrize("status", [AssessmentStatus.UNAVAILABLE, AssessmentStatus.STALE])
def test_read_only_statuses_cannot_be_logged(status):
    with pytest.raises(ValueError):
        NewsAssessment("AMD", date(2026, 12, 11), NOW, status)


def test_long_texts_are_truncated_to_limits():
    text = "Ez egy hosszú mondat a hírekről " * 40
    assessment = _ok(summary_hu="Első. Második. Harmadik. Negyedik.", implication_hu=text)
    assert assessment.summary_hu == "Első. Második. Harmadik."
    assert len(assessment.implication_hu) <= MAX_IMPLICATION_CHARS
    assert assessment.implication_hu.endswith("…")
    long_summary = _ok(summary_hu=text).summary_hu
    assert len(long_summary) <= MAX_SUMMARY_CHARS


def test_news_item_validation():
    with pytest.raises(ValueError):
        NewsItem("   ", NewsSource.SEC, NOW)
    with pytest.raises(ValueError):
        NewsItem("x", NewsSource.SEC, datetime(2026, 12, 11))  # időzóna nélkül
    assert NewsItem("x", NewsSource.SEC, None, "javascript:alert(1)").url is None
    assert _item().with_impact(NewsImpact.NEGATIVE).impact is NewsImpact.NEGATIVE


def test_upcoming_event_rules():
    assert UpcomingEvent("earnings", date(2026, 12, 19), 8).days_until == 8
    with pytest.raises(ValueError):
        UpcomingEvent("dividend", date(2026, 12, 19), 8)
    with pytest.raises(ValueError):
        UpcomingEvent("earnings", date(2026, 12, 1), -10)


# -- a nyelvi modell válaszának validálása -------------------------------------------

VALID = {
    "risk_level": "elevated",
    "tone": "negative",
    "summary_hu": "Két negatív hír jelent meg.",
    "implication_hu": "A kilengés a szokásosnál nagyobb lehet.",
    "drivers": [{"index": 1, "impact": "negative"}, {"index": 0, "impact": "neutral"}],
}


def test_valid_llm_response_is_accepted():
    verdict = verdict_from_llm(VALID, candidate_count=3)
    assert verdict.risk_level is RiskLevel.ELEVATED
    assert verdict.impacts == {1: NewsImpact.NEGATIVE, 0: NewsImpact.NEUTRAL}


def test_unknown_driver_impact_becomes_none_and_unknown_index_is_dropped():
    raw = {**VALID, "drivers": [{"index": 0, "impact": "bullish"}, {"index": 9, "impact": "negative"}, {"index": True, "impact": "negative"}]}
    assert verdict_from_llm(raw, candidate_count=2).impacts == {}


@pytest.mark.parametrize(
    "broken",
    [
        {**VALID, "risk_level": "extreme"},          # ismeretlen enum
        {**VALID, "tone": None},
        {k: v for k, v in VALID.items() if k != "summary_hu"},  # hiányzó mező
        {**VALID, "implication_hu": "  "},
        "nem objektum",
    ],
)
def test_invalid_llm_responses_are_rejected(broken):
    with pytest.raises(InvalidLlmResponse):
        verdict_from_llm(broken, candidate_count=2)


@pytest.mark.parametrize(
    "text",
    [
        "Érdemes most venni, vegyél belőle.",
        "Az árfolyam emelkedni fog a jelentés után.",
        "Az elemzők árcélja 200 dollár.",
        "Erős vételi jelzés.",
        "A részvény esni fog.",
    ],
)
def test_directional_text_is_rejected(text):
    assert contains_direction(text)
    with pytest.raises(InvalidLlmResponse, match="irány"):
        verdict_from_llm({**VALID, "implication_hu": text}, candidate_count=2)


@pytest.mark.parametrize(
    "text",
    [
        "A kilengés a szokásosnál nagyobb lehet.",
        "Nagyobb az esély, hogy az ár a becsült sáv alsó szélét is átlépi.",
        "A bizonytalanság emelkedni fog a gyorsjelentés előtt.",
        "A vezérigazgató részvényeladást jelentett be.",
    ],
)
def test_risk_language_is_allowed(text):
    assert not contains_direction(text)
