"""Friss hírcímek a Yahoo Finance keresőjéből, API-kulcs nélkül (`INewsProvider`).

A Yahoo nem hivatalos, változhat; hibánál kivételt dob, a hívó use case ezt
forrás-hibaként rögzíti — a napi előrejelzést nem akasztja meg.
"""

from __future__ import annotations

from datetime import datetime, timezone

import httpx

from app.domain.entities.news_context import NewsItem, NewsSource
from app.domain.ports.news import INewsProvider

SEARCH_URL = "https://query1.finance.yahoo.com/v1/finance/search"
MAX_HEADLINES = 20
TIMEOUT_SECONDS = 15.0
# A Yahoo az ismeretlen klienseket gyakran elutasítja; általános böngésző-azonosító, személyes adat nélkül.
USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"


class YahooNewsProvider(INewsProvider):
    def __init__(self, client: httpx.Client | None = None, max_items: int = MAX_HEADLINES) -> None:
        self._client = client or httpx.Client(timeout=TIMEOUT_SECONDS, headers={"User-Agent": USER_AGENT})
        self._max_items = max_items

    def headlines(self, ticker: str, since: datetime) -> list[NewsItem]:
        symbol = ticker.upper()
        response = self._client.get(
            SEARCH_URL, params={"q": symbol, "quotesCount": 0, "newsCount": self._max_items, "enableFuzzyQuery": "false"}
        )
        response.raise_for_status()
        items: list[NewsItem] = []
        seen: set[str] = set()
        for raw in response.json().get("news") or []:
            item = self._parse(raw, symbol)
            if item is None or item.published_at is None or item.published_at < since:
                continue
            key = item.title.casefold()
            if key in seen:
                continue
            seen.add(key)
            items.append(item)
        items.sort(key=lambda i: i.published_at, reverse=True)
        return items[: self._max_items]

    @staticmethod
    def _parse(raw: object, symbol: str) -> NewsItem | None:
        if not isinstance(raw, dict):
            return None
        related = raw.get("relatedTickers")
        if isinstance(related, list) and related and symbol not in {str(t).upper() for t in related}:
            return None  # a keresés néha más cégről szóló hírt is ad
        title = raw.get("title")
        published = raw.get("providerPublishTime")
        if not isinstance(title, str) or not title.strip() or not isinstance(published, (int, float)):
            return None
        link = raw.get("link") if isinstance(raw.get("link"), str) else None
        return NewsItem(
            title=title,
            source=NewsSource.YAHOO,
            published_at=datetime.fromtimestamp(published, tz=timezone.utc),
            url=link,
        )
