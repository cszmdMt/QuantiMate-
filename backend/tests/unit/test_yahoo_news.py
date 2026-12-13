"""A Yahoo-hírek adaptere hálózat nélkül (httpx.MockTransport)."""

from datetime import datetime, timezone

import httpx
import pytest

from app.domain.entities.news_context import NewsSource
from app.infrastructure.news.yahoo_news import YahooNewsProvider

SINCE = datetime(2026, 12, 4, tzinfo=timezone.utc)


def _ts(day: int, hour: int = 12) -> int:
    return int(datetime(2026, 12, day, hour, tzinfo=timezone.utc).timestamp())


PAYLOAD = {
    "news": [
        {"title": "Older story", "link": "https://finance.yahoo.com/a", "providerPublishTime": _ts(9), "relatedTickers": ["NVDA"]},
        {"title": "US weighs new export limits", "link": "https://finance.yahoo.com/b", "providerPublishTime": _ts(11), "relatedTickers": ["NVDA", "AMD"]},
        {"title": "us weighs new export limits", "link": "https://finance.yahoo.com/dup", "providerPublishTime": _ts(10)},  # ismétlés
        {"title": "Too old", "link": "https://finance.yahoo.com/c", "providerPublishTime": _ts(1)},
        {"title": "About Apple only", "providerPublishTime": _ts(11), "relatedTickers": ["AAPL"]},
        {"title": "", "providerPublishTime": _ts(11)},
        {"title": "No timestamp"},
        "garbage",
    ]
}


def _provider(handler) -> YahooNewsProvider:
    return YahooNewsProvider(httpx.Client(transport=httpx.MockTransport(handler)))


def test_headlines_are_parsed_filtered_and_sorted():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = request.url
        return httpx.Response(200, json=PAYLOAD)

    items = _provider(handler).headlines("nvda", SINCE)
    assert seen["url"].host == "query1.finance.yahoo.com"
    assert seen["url"].params["q"] == "NVDA"
    assert [i.title for i in items] == ["US weighs new export limits", "Older story"]
    assert items[0].source is NewsSource.YAHOO
    assert items[0].published_at == datetime(2026, 12, 11, 12, tzinfo=timezone.utc)
    assert items[0].url == "https://finance.yahoo.com/b" and items[0].impact is None


def test_http_error_is_raised_for_the_caller():
    with pytest.raises(httpx.HTTPStatusError):
        _provider(lambda request: httpx.Response(429)).headlines("NVDA", SINCE)


def test_empty_answer_is_an_empty_list():
    assert _provider(lambda request: httpx.Response(200, json={})).headlines("NVDA", SINCE) == []
