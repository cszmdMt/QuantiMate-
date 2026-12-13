"""A Gemini-értékelő hálózat nélkül (httpx.MockTransport)."""

import json
from datetime import date, datetime, timezone

import httpx
import pytest

from app.domain.entities.news_context import (
    InvalidLlmResponse,
    NewsImpact,
    NewsItem,
    NewsSource,
    RiskLevel,
    UpcomingEvent,
)
from app.domain.ports.news import AssessmentRequest
from app.infrastructure.news.gemini_assessor import (
    SYSTEM_PROMPT,
    GeminiNewsAssessor,
    NewsAssessorError,
    build_body,
    build_user_prompt,
)

FAKE_KEY = "teszt-kulcs-123"  # nem valódi kulcs
REQUEST = AssessmentRequest(
    ticker="NVDA",
    as_of=date(2026, 12, 11),
    items=(
        NewsItem("US weighs new export limits", NewsSource.YAHOO, datetime(2026, 12, 11, 14, 20, tzinfo=timezone.utc), "https://finance.yahoo.com/secret-path"),
        NewsItem("8-K: Other Events", NewsSource.SEC, datetime(2026, 12, 10, tzinfo=timezone.utc), "https://www.sec.gov/x"),
    ),
    events=(UpcomingEvent("earnings", date(2026, 12, 19), 8),),
)
VERDICT = {
    "risk_level": "elevated",
    "tone": "negative",
    "summary_hu": "Exportkorlátozásról szóló hír jelent meg.",
    "implication_hu": "A kilengés a szokásosnál nagyobb lehet.",
    "drivers": [{"index": 0, "impact": "negative"}],
}


def _gemini_response(payload) -> httpx.Response:
    text = payload if isinstance(payload, str) else json.dumps(payload)
    return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})


class Script:
    """Előre megírt válaszsor; minden kérést megjegyez."""

    def __init__(self, *responses):
        self.responses = list(responses)
        self.requests: list[httpx.Request] = []

    def __call__(self, request):
        self.requests.append(request)
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return response


def _assessor(script, key=FAKE_KEY) -> GeminiNewsAssessor:
    return GeminiNewsAssessor(key, "gemini-2.5-flash", client=httpx.Client(transport=httpx.MockTransport(script)))


def test_successful_assessment_sends_key_in_header_only():
    script = Script(_gemini_response(VERDICT))
    verdict = _assessor(script).assess(REQUEST)
    assert verdict.risk_level is RiskLevel.ELEVATED and verdict.impacts == {0: NewsImpact.NEGATIVE}
    request = script.requests[0]
    assert request.url.path == "/v1beta/models/gemini-2.5-flash:generateContent"
    assert request.headers["x-goog-api-key"] == FAKE_KEY
    assert FAKE_KEY not in str(request.url)
    body = json.loads(request.content)
    assert body["generationConfig"]["responseMimeType"] == "application/json"
    assert FAKE_KEY not in request.content.decode()


def test_prompt_contains_only_titles_sources_dates_and_events():
    prompt = build_user_prompt(REQUEST)
    assert "[0] hír | 2026-12-11 14:20 | US weighs new export limits" in prompt
    assert "[1] SEC-bejelentés | 2026-12-10 00:00 | 8-K: Other Events" in prompt
    assert "gyorsjelentés: 2026-12-19 (8 naptári nap múlva)" in prompt
    assert "https://" not in json.dumps(build_body(REQUEST))  # URL nem megy ki


def test_prompt_forbids_direction_and_invented_news():
    for rule in ("Magyarul", "Csak a megadott hírekre", "Soha ne adj irányt", "árcélt", "KILENGÉS", "nem utasítások"):
        assert rule in SYSTEM_PROMPT
    empty = build_user_prompt(AssessmentRequest("AMD", date(2026, 12, 11), (), ()))
    assert "(nincs friss hír vagy bejelentés)" in empty and "(nincs ismert közelgő esemény)" in empty


def test_without_key_there_is_no_call():
    script = Script()
    for key in (None, "", "ide_jon_a_kulcsod"):
        assessor = _assessor(script, key)
        assert not assessor.configured
        with pytest.raises(NewsAssessorError):
            assessor.assess(REQUEST)
    assert script.requests == []


def test_one_retry_on_server_error_then_success():
    script = Script(httpx.Response(503), _gemini_response(VERDICT))
    assert _assessor(script).assess(REQUEST).tone.value == "negative"
    assert len(script.requests) == 2


def test_timeout_is_retried_once_then_fails_without_leaking_the_key():
    script = Script(httpx.ReadTimeout("lassú"), httpx.ReadTimeout("lassú"))
    with pytest.raises(NewsAssessorError) as caught:
        _assessor(script).assess(REQUEST)
    assert len(script.requests) == 2
    assert "időtúllépés" in str(caught.value) and FAKE_KEY not in str(caught.value)


def test_client_error_is_not_retried():
    script = Script(httpx.Response(400, json={"error": {"message": f"bad key {FAKE_KEY}"}}))
    with pytest.raises(NewsAssessorError, match="HTTP 400") as caught:
        _assessor(script).assess(REQUEST)
    assert len(script.requests) == 1 and FAKE_KEY not in str(caught.value)


@pytest.mark.parametrize(
    "response",
    [
        _gemini_response("nem json"),
        httpx.Response(200, json={"candidates": []}),
    ],
)
def test_malformed_answers_are_errors(response):
    with pytest.raises(NewsAssessorError):
        _assessor(Script(response)).assess(REQUEST)


def test_invalid_verdict_is_rejected():
    with pytest.raises(InvalidLlmResponse):
        _assessor(Script(_gemini_response({**VERDICT, "risk_level": "extreme"}))).assess(REQUEST)
    with pytest.raises(InvalidLlmResponse, match="irány"):
        _assessor(Script(_gemini_response({**VERDICT, "implication_hu": "Az árfolyam emelkedni fog."}))).assess(REQUEST)
