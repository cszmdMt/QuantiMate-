"""Külső szolgáltatói portok."""

from abc import ABC, abstractmethod
from datetime import datetime
from dataclasses import dataclass
from enum import Enum

from app.domain.entities.daily_forecast import DailyBar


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
