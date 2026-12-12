"""Külső szolgáltatói portok."""

from abc import ABC, abstractmethod
from datetime import date, datetime
from dataclasses import dataclass
from enum import Enum

from app.domain.entities.daily_forecast import DailyBar, EarningsEvent, RegimeReading, VolatilityModelForecast


class ComponentState(str, Enum):
    """Egy rendszerelem állapota a kezdőoldal SYSTEMS paneljén."""

    LIVE = "live"          # működik és azonnal használható
    ON_CALL = "on_call"    # konfigurált, igény szerint indul (pl. külső API)
    OFFLINE = "offline"    # nem elérhető vagy nincs beállítva


@dataclass(frozen=True, slots=True)
class ComponentHealth:
    component_id: str
    name: str
    state: ComponentState
    detail: str


class IHealthProbe(ABC):
    """Egyetlen rendszerelem állapotát ellenőrző szonda."""

    @abstractmethod
    def check(self) -> ComponentHealth:
        """Gyors, mellékhatásmentes állapotellenőrzés."""


class IDailyBarsProvider(ABC):
    """Lezárt kereskedési napok korrigált OHLC adatai."""

    @abstractmethod
    def completed_bars(self, ticker: str, now: datetime) -> list[DailyBar]:
        """Az összes LEZÁRT nap (a még futó kereskedési nap nélkül), időrendben."""


class IRegimeEstimator(ABC):
    @abstractmethod
    def estimate(self, ticker: str, bars: list[DailyBar]) -> "RegimeReading | None":
        """Rezsim az utolsó napra, CSAK a kapott (origóig tartó) adatokból."""


class IEarningsCalendar(ABC):
    @abstractmethod
    def next_event(self, ticker: str, as_of: "date") -> "EarningsEvent | None":
        """A következő gyorsjelentés az `as_of` nap után."""


class IVolatilityModel(ABC):
    @abstractmethod
    def forecast(self, ticker: str, bars: list[DailyBar]) -> "VolatilityModelForecast | None":
        """A következő napi σ; tanítás/újratanítás csak az origóig ismert adatból."""
