from datetime import date, datetime, timezone

from app.domain.entities.news_context import AssessmentStatus, NewsAssessment, NewsTone, RiskLevel
from app.domain.ports.providers import ComponentState
from app.infrastructure.news.jsonl_news_store import JsonlNewsContextStore
from app.infrastructure.news.news_probe import NewsContextProbe

TODAY = date(2026, 12, 13)


def _assessment(ticker: str, day: date, status=AssessmentStatus.OK) -> NewsAssessment:
    stamp = datetime(day.year, day.month, day.day, 22, tzinfo=timezone.utc)
    if status is AssessmentStatus.OK:
        return NewsAssessment(
            ticker, day, stamp, status, risk_level=RiskLevel.NORMAL, tone=NewsTone.NEUTRAL,
            summary_hu="Nincs friss hír.", implication_hu="A kilengés a szokásos lehet.", model="gemini-test",
        )
    return NewsAssessment(ticker, day, stamp, status)


def _probe(store, configured=True, tickers=("NVDA", "AMD")):
    return NewsContextProbe(store, list(tickers), configured, today=lambda: TODAY).check()


def test_without_key_the_component_is_offline(tmp_path):
    health = _probe(JsonlNewsContextStore(tmp_path), configured=False)
    assert health.component_id == "news_context"
    assert health.state is ComponentState.OFFLINE and health.detail == "no GEMINI_API_KEY"


def test_not_started_is_on_call(tmp_path):
    assert _probe(JsonlNewsContextStore(tmp_path)).state is ComponentState.ON_CALL


def test_fresh_ok_assessments_are_live(tmp_path):
    store = JsonlNewsContextStore(tmp_path)
    store.append(_assessment("NVDA", date(2026, 12, 11)))
    store.append(_assessment("AMD", date(2026, 12, 11)))
    health = _probe(store)
    assert health.state is ComponentState.LIVE and "NVDA 2026-12-11" in health.detail


def test_worst_ticker_wins(tmp_path):
    store = JsonlNewsContextStore(tmp_path)
    store.append(_assessment("NVDA", date(2026, 12, 11)))
    store.append(_assessment("AMD", date(2026, 12, 1)))
    assert _probe(store).state is ComponentState.ON_CALL                     # elavult
    store.append(_assessment("AMD", date(2026, 12, 11), AssessmentStatus.NO_API_KEY))
    assert _probe(store).state is ComponentState.ON_CALL
    store.append(_assessment("AMD", date(2026, 12, 12), AssessmentStatus.ERROR))
    health = _probe(store)
    assert health.state is ComponentState.OFFLINE and "AMD: last run failed" in health.detail


def test_broken_chain_is_offline(tmp_path):
    store = JsonlNewsContextStore(tmp_path)
    store.append(_assessment("NVDA", date(2026, 12, 11)))
    path = tmp_path / "NVDA.jsonl"
    path.write_text(path.read_text(encoding="utf-8").replace('"normal"', '"high"'), encoding="utf-8")
    health = _probe(JsonlNewsContextStore(tmp_path), tickers=("NVDA",))
    assert health.state is ComponentState.OFFLINE and "chain broken" in health.detail
