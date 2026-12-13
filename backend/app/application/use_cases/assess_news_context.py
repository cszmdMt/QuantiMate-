"""Use case: a napi hírkörnyezet-értékelés elkészítése és naplózása (tickerenként naponta egyszer).

Lépések: hírcímek + SEC-bejelentések + közelgő események összegyűjtése → értékelés a
nyelvi modellel → validálás → hash-láncolt naplóba írás. Bármelyik forrás hibázhat:
* egy forrás hibája csak feljegyzés, a többi adat ettől még bekerül;
* ha MINDEN hírforrás hibázott, nincs mit értékelni → `error`;
* kulcs nélkül nincs modellhívás → `no_api_key` (a hírek és események bekerülnek);
* a modell hibája vagy elfogadhatatlan válasza → `error` (kitalált érték nélkül).
A meglévő előrejelzést és annak naplóját ez a use case nem érinti.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from datetime import date, datetime, time, timedelta, timezone

from app.domain.entities.news_context import (
    MAX_DRIVERS,
    AssessmentStatus,
    NewsAssessment,
    NewsItem,
    UpcomingEvent,
)
from app.domain.ports.news import (
    AssessmentRequest,
    IFilingsProvider,
    INewsAssessor,
    INewsContextStore,
    INewsProvider,
    IUpcomingEvents,
)

LOOKBACK_DAYS = 7
MAX_CANDIDATES = 20
MAX_ERROR_CHARS = 300

logger = logging.getLogger("quantimate.news")


def _describe(error: Exception) -> str:
    message = getattr(error, "message", None) or str(error) or type(error).__name__
    return f"{type(error).__name__}: {message}"[:MAX_ERROR_CHARS]


class AssessNewsContext:
    def __init__(
        self,
        store: INewsContextStore,
        assessor: INewsAssessor,
        news: INewsProvider | None = None,
        filings: IFilingsProvider | None = None,
        events: IUpcomingEvents | None = None,
        clock: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
        lookback_days: int = LOOKBACK_DAYS,
    ) -> None:
        self._store = store
        self._assessor = assessor
        self._news = news
        self._filings = filings
        self._events = events
        self._clock = clock
        self._lookback = lookback_days

    def execute(self, ticker: str, as_of: date) -> NewsAssessment | None:
        """Az új értékelés; `None`, ha erre a napra már van bejegyzés."""
        symbol = ticker.upper()
        if self._store.has(symbol, as_of):
            logger.info("%s: a(z) %s napra már van hírkörnyezet-értékelés — kihagyva.", symbol, as_of)
            return None
        now = self._clock()
        items, source_errors = self._collect(symbol, as_of, now)
        events = self._upcoming(symbol, as_of, source_errors)
        assessment = self._assess(symbol, as_of, now, items, events, source_errors)
        self._store.append(assessment)
        return assessment

    # -- gyűjtés ----------------------------------------------------------------------

    def _collect(self, symbol: str, as_of: date, now: datetime) -> tuple[list[NewsItem], dict[str, str]]:
        since_day = as_of - timedelta(days=self._lookback)
        since = datetime.combine(since_day, time.min, tzinfo=timezone.utc)
        sources: list[tuple[str, Callable[[], list[NewsItem]]]] = []
        if self._news is not None:
            sources.append(("yahoo", lambda: self._news.headlines(symbol, since)))
        if self._filings is not None:
            sources.append(("sec", lambda: self._filings.filings(symbol, since_day)))
        items: list[NewsItem] = []
        errors: dict[str, str] = {}
        for name, fetch in sources:
            try:
                items.extend(fetch())
            except Exception as error:  # noqa: BLE001 — egy forrás hibája nem állíthatja meg a többit
                errors[name] = _describe(error)
                logger.warning("%s: a(z) %s forrás nem elérhető: %s", symbol, name, errors[name])
        if sources and len(errors) == len(sources):
            errors["all_sources"] = "Egyik hírforrás sem volt elérhető."
        fresh = [i for i in items if i.published_at is None or i.published_at <= now]
        fresh.sort(key=lambda i: i.published_at or since, reverse=True)
        return fresh[:MAX_CANDIDATES], errors

    def _upcoming(self, symbol: str, as_of: date, errors: dict[str, str]) -> list[UpcomingEvent]:
        if self._events is None:
            return []
        try:
            return [e for e in self._events.upcoming(symbol, as_of) if e.days_until >= 0]
        except Exception as error:  # noqa: BLE001
            errors["events"] = _describe(error)
            logger.warning("%s: a közelgő események nem olvashatók: %s", symbol, errors["events"])
            return []

    # -- értékelés --------------------------------------------------------------------

    def _assess(
        self,
        symbol: str,
        as_of: date,
        now: datetime,
        items: list[NewsItem],
        events: list[UpcomingEvent],
        source_errors: dict[str, str],
    ) -> NewsAssessment:
        base = dict(ticker=symbol, as_of=as_of, generated_at=now, upcoming_events=tuple(events))
        notes = "; ".join(f"{name}: {text}" for name, text in source_errors.items()) or None
        unlabelled = tuple(items[:MAX_DRIVERS])

        if "all_sources" in source_errors:
            return NewsAssessment(status=AssessmentStatus.ERROR, error=notes, **base)
        if not self._assessor.configured:
            return NewsAssessment(status=AssessmentStatus.NO_API_KEY, drivers=unlabelled, error=notes, **base)
        try:
            verdict = self._assessor.assess(AssessmentRequest(symbol, as_of, tuple(items), tuple(events)))
        except Exception as error:  # noqa: BLE001 — a modell hibája `error` állapot, nem kivétel
            problem = _describe(error)
            logger.warning("%s: a hírkörnyezet értékelése nem sikerült: %s", symbol, problem)
            return NewsAssessment(
                status=AssessmentStatus.ERROR, drivers=unlabelled, model=self._assessor.model,
                error="; ".join(filter(None, [problem, notes])), **base,
            )
        drivers = tuple(items[index].with_impact(impact) for index, impact in verdict.impacts.items())
        return NewsAssessment(
            status=AssessmentStatus.OK,
            risk_level=verdict.risk_level,
            tone=verdict.tone,
            summary_hu=verdict.summary_hu,
            implication_hu=verdict.implication_hu,
            drivers=drivers,
            model=self._assessor.model,
            error=notes,
            **base,
        )
