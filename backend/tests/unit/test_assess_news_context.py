from datetime import date, datetime, timedelta, timezone

import pytest

from app.application.use_cases.assess_news_context import AssessNewsContext
from app.domain.entities.news_context import (
    AssessmentStatus,
    InvalidLlmResponse,
    LlmVerdict,
    NewsImpact,
    NewsItem,
    NewsSource,
    NewsTone,
    RiskLevel,
    UpcomingEvent,
)
from app.domain.exceptions import DataUnavailableError
from app.domain.ports.news import INewsAssessor
from app.infrastructure.news.jsonl_news_store import JsonlNewsContextStore

AS_OF = date(2026, 12, 11)
NOW = datetime(2026, 12, 11, 22, 0, 3, tzinfo=timezone.utc)


def _at(day: int, hour: int = 12) -> datetime:
    return datetime(2026, 12, day, hour, tzinfo=timezone.utc)


class News:
    def __init__(self, items=None, error=None):
        self.items, self.error, self.calls = items or [], error, []

    def headlines(self, ticker, since):
        self.calls.append((ticker, since))
        if self.error:
            raise self.error
        return list(self.items)


class Filings:
    def __init__(self, items=None, error=None):
        self.items, self.error = items or [], error

    def filings(self, ticker, since):
        if self.error:
            raise self.error
        return list(self.items)


class Events:
    def __init__(self, events=None, error=None):
        self.events, self.error = events or [], error

    def upcoming(self, ticker, as_of):
        if self.error:
            raise self.error
        return list(self.events)


class Assessor(INewsAssessor):
    def __init__(self, verdict=None, error=None, configured=True):
        self.verdict, self.error, self._configured = verdict, error, configured
        self.requests = []

    @property
    def model(self):
        return "gemini-test"

    @property
    def configured(self):
        return self._configured

    def assess(self, request):
        self.requests.append(request)
        if self.error:
            raise self.error
        return self.verdict


YAHOO = [
    NewsItem("Older headline", NewsSource.YAHOO, _at(9), "https://finance.yahoo.com/a"),
    NewsItem("Export limits", NewsSource.YAHOO, _at(11), "https://finance.yahoo.com/b"),
    NewsItem("From the future", NewsSource.YAHOO, _at(12), None),  # NOW után: kimarad
]
SEC = [NewsItem("8-K: Other Events", NewsSource.SEC, _at(10), "https://www.sec.gov/x")]
EARNINGS = [UpcomingEvent("earnings", date(2026, 12, 19), 8)]
VERDICT = LlmVerdict(
    RiskLevel.ELEVATED, NewsTone.NEGATIVE, "Exportkorlátozásról szóló hír jelent meg.",
    "A kilengés a szokásosnál nagyobb lehet.", {0: NewsImpact.NEGATIVE, 1: NewsImpact.NEUTRAL},
)


def _use_case(tmp_path, assessor, news=None, filings=None, events=None):
    store = JsonlNewsContextStore(tmp_path)
    use_case = AssessNewsContext(
        store, assessor,
        news=news if news is not None else News(YAHOO),
        filings=filings if filings is not None else Filings(SEC),
        events=events if events is not None else Events(EARNINGS),
        clock=lambda: NOW,
    )
    return use_case, store


def test_ok_assessment_uses_only_given_news_and_is_logged(tmp_path):
    assessor = Assessor(VERDICT)
    use_case, store = _use_case(tmp_path, assessor)
    result = use_case.execute("nvda", AS_OF)

    request = assessor.requests[0]
    assert [i.title for i in request.items] == ["Export limits", "8-K: Other Events", "Older headline"]
    assert request.events == tuple(EARNINGS) and request.as_of == AS_OF
    assert result.status is AssessmentStatus.OK and result.model == "gemini-test"
    assert [(d.title, d.impact) for d in result.drivers] == [
        ("Export limits", NewsImpact.NEGATIVE), ("8-K: Other Events", NewsImpact.NEUTRAL),
    ]
    assert store.history("NVDA") == [result] and store.chain_ok("NVDA")


def test_lookback_window_is_seven_days(tmp_path):
    news = News(YAHOO)
    _use_case(tmp_path, Assessor(VERDICT), news=news)[0].execute("NVDA", AS_OF)
    assert news.calls[0][1] == datetime(2026, 12, 4, tzinfo=timezone.utc)


def test_runs_at_most_once_per_day(tmp_path):
    assessor = Assessor(VERDICT)
    use_case, store = _use_case(tmp_path, assessor)
    assert use_case.execute("NVDA", AS_OF) is not None
    assert use_case.execute("NVDA", AS_OF) is None
    assert len(assessor.requests) == 1 and len(store.history("NVDA")) == 1
    assert use_case.execute("NVDA", AS_OF + timedelta(days=1)) is not None


def test_without_api_key_no_call_but_news_and_events_are_kept(tmp_path):
    assessor = Assessor(VERDICT, configured=False)
    result = _use_case(tmp_path, assessor)[0].execute("NVDA", AS_OF)
    assert assessor.requests == []
    assert result.status is AssessmentStatus.NO_API_KEY
    assert result.risk_level is None and result.summary_hu is None and result.model is None
    assert [d.title for d in result.drivers] == ["Export limits", "8-K: Other Events", "Older headline"]
    assert all(d.impact is None for d in result.drivers)
    assert result.upcoming_events == tuple(EARNINGS)


@pytest.mark.parametrize("error", [RuntimeError("HTTP 500"), InvalidLlmResponse("Hiányzó mező: tone")])
def test_model_failure_is_an_error_without_invented_values(tmp_path, error):
    result = _use_case(tmp_path, Assessor(error=error))[0].execute("NVDA", AS_OF)
    assert result.status is AssessmentStatus.ERROR
    assert result.risk_level is None and result.tone is None and result.summary_hu is None
    assert len(result.drivers) == 3 and result.upcoming_events == tuple(EARNINGS)
    assert type(error).__name__ in result.error


def test_one_failing_source_does_not_block_the_assessment(tmp_path):
    assessor = Assessor(LlmVerdict(RiskLevel.NORMAL, NewsTone.NEUTRAL, "Egy bejelentés jelent meg.", "A kilengés a szokásos lehet.", {}))
    use_case, _ = _use_case(
        tmp_path, assessor,
        filings=Filings(error=DataUnavailableError("A SEC-lekérdezéshez a .env SEC_CONTACT_EMAIL értéke szükséges.")),
        events=Events(error=RuntimeError("nincs napló")),
    )
    result = use_case.execute("NVDA", AS_OF)
    assert result.status is AssessmentStatus.OK
    assert [i.source for i in assessor.requests[0].items] == [NewsSource.YAHOO, NewsSource.YAHOO]
    assert "sec:" in result.error and "events:" in result.error
    assert result.upcoming_events == ()


def test_all_news_sources_failing_is_an_error_and_the_model_is_not_called(tmp_path):
    assessor = Assessor(VERDICT)
    use_case, _ = _use_case(tmp_path, assessor, news=News(error=ConnectionError("nincs hálózat")), filings=Filings(error=TimeoutError()))
    result = use_case.execute("NVDA", AS_OF)
    assert assessor.requests == []
    assert result.status is AssessmentStatus.ERROR and result.drivers == ()
    assert "Egyik hírforrás sem" in result.error
    assert result.upcoming_events == tuple(EARNINGS)


def test_no_news_at_all_is_still_assessed_honestly(tmp_path):
    assessor = Assessor(LlmVerdict(RiskLevel.NORMAL, NewsTone.NEUTRAL, "Nem jelent meg friss hír.", "A kilengés a szokásos lehet.", {}))
    result = _use_case(tmp_path, assessor, news=News([]), filings=Filings([]))[0].execute("AMD", AS_OF)
    assert assessor.requests[0].items == ()
    assert result.status is AssessmentStatus.OK and result.drivers == ()
