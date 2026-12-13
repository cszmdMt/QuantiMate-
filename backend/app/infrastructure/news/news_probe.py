"""SYSTEMS-panel szonda a Hírkörnyezet-réteghez (`IHealthProbe`) — csak fájlt és konfigurációt néz.

* OFFLINE: nincs Gemini-kulcs, sérült a hírnapló lánca, vagy a legutóbbi értékelés hibás;
* ON_CALL: van kulcs, de még nincs (friss) `ok` értékelés valamelyik tickerre;
* LIVE: minden követett tickernek van friss, `ok` állapotú értékelése.
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import date

from app.domain.entities.news_context import STALE_AFTER_DAYS, AssessmentStatus
from app.domain.ports.news import INewsContextStore
from app.domain.ports.providers import ComponentHealth, ComponentState, IHealthProbe

COMPONENT_ID = "news_context"
COMPONENT_NAME = "news context"
_SEVERITY = {ComponentState.LIVE: 0, ComponentState.ON_CALL: 1, ComponentState.OFFLINE: 2}


class NewsContextProbe(IHealthProbe):
    def __init__(
        self,
        store: INewsContextStore,
        tickers: list[str],
        api_key_configured: bool,
        today: Callable[[], date] = date.today,
    ) -> None:
        self._store = store
        self._tickers = [t.upper() for t in tickers]
        self._configured = api_key_configured
        self._today = today

    def _one(self, ticker: str) -> tuple[ComponentState, str]:
        try:
            if not self._store.chain_ok(ticker):
                return ComponentState.OFFLINE, f"{ticker}: chain broken"
            history = self._store.history(ticker)
        except (OSError, ValueError) as error:
            return ComponentState.OFFLINE, f"{ticker}: unreadable ({type(error).__name__})"
        if not history:
            return ComponentState.ON_CALL, f"{ticker}: not started"
        latest = max(history, key=lambda a: (a.as_of, a.generated_at))
        if latest.status is AssessmentStatus.ERROR:
            return ComponentState.OFFLINE, f"{ticker}: last run failed ({latest.as_of})"
        if (self._today() - latest.as_of).days > STALE_AFTER_DAYS:
            return ComponentState.ON_CALL, f"{ticker}: stale ({latest.as_of})"
        if latest.status is not AssessmentStatus.OK:
            return ComponentState.ON_CALL, f"{ticker}: {latest.status.value}"
        return ComponentState.LIVE, f"{ticker} {latest.as_of}"

    def check(self) -> ComponentHealth:
        if not self._configured:
            return ComponentHealth(COMPONENT_ID, COMPONENT_NAME, ComponentState.OFFLINE, "no GEMINI_API_KEY")
        if not self._tickers:
            return ComponentHealth(COMPONENT_ID, COMPONENT_NAME, ComponentState.OFFLINE, "no tickers configured")
        results = [self._one(ticker) for ticker in self._tickers]
        worst = max((state for state, _ in results), key=_SEVERITY.__getitem__)
        return ComponentHealth(COMPONENT_ID, COMPONENT_NAME, worst, " · ".join(detail for _, detail in results))
