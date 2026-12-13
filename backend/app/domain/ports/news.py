"""A „Hírkörnyezet” réteg portjai: hírforrások, a nyelvi értékelő és a hírnapló."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import date, datetime

from app.domain.entities.news_context import LlmVerdict, NewsAssessment, NewsItem, UpcomingEvent


class INewsProvider(ABC):
    """Friss hírcímek egy tickerhez."""

    @abstractmethod
    def headlines(self, ticker: str, since: datetime) -> list[NewsItem]:
        """A `since` óta megjelent hírcímek (újabbak elöl)."""


class IFilingsProvider(ABC):
    """Hivatalos tőzsdei bejelentések (SEC EDGAR) egy tickerhez."""

    @abstractmethod
    def filings(self, ticker: str, since: date) -> list[NewsItem]:
        """A `since` napon vagy utána beadott bejelentések (újabbak elöl)."""


class IUpcomingEvents(ABC):
    """Közelgő, a kilengést befolyásoló események (egyelőre: gyorsjelentés)."""

    @abstractmethod
    def upcoming(self, ticker: str, as_of: date) -> list[UpcomingEvent]:
        """Az `as_of` utáni ismert események."""


@dataclass(frozen=True, slots=True)
class AssessmentRequest:
    """Ami a nyelvi modellhez kimegy: csak hírcímek, források, dátumok és események."""

    ticker: str
    as_of: date
    items: tuple[NewsItem, ...]
    events: tuple[UpcomingEvent, ...]


class INewsAssessor(ABC):
    """Nyelvi modell, amely a hírekből kockázati (nem irány-) értékelést ír."""

    @property
    @abstractmethod
    def model(self) -> str:
        """A használt modell neve."""

    @property
    @abstractmethod
    def configured(self) -> bool:
        """Van-e használható API-kulcs (nélküle nem hívható)."""

    @abstractmethod
    def assess(self, request: AssessmentRequest) -> LlmVerdict:
        """Validált értékelés; hiba vagy elfogadhatatlan válasz esetén kivétel."""


class INewsContextStore(ABC):
    """Tickerenkénti, hash-láncolt, csak hozzáfűzhető hírnapló."""

    @abstractmethod
    def history(self, ticker: str) -> list[NewsAssessment]:
        """Az összes értékelés a felírás sorrendjében."""

    @abstractmethod
    def has(self, ticker: str, as_of: date) -> bool:
        """Van-e már bejegyzés erre a kereskedési napra."""

    @abstractmethod
    def append(self, assessment: NewsAssessment) -> None:
        """Új értékelés a lánc végére."""

    @abstractmethod
    def chain_ok(self, ticker: str) -> bool:
        """A ticker hírnaplójának hash-lánca ép-e (üres napló: ép)."""
