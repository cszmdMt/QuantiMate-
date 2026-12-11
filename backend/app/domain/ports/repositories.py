"""Tárolói portok (Repository minta) — a domain csak ezeket az interfészeket ismeri."""

from abc import ABC, abstractmethod

from app.domain.entities.alert import AlertRule
from app.domain.entities.experiment import ExperimentRun
from app.domain.entities.trade import Trade


class IExperimentRepository(ABC):
    """Közzétett kísérleti futások olvasása."""

    @abstractmethod
    def list_runs(self) -> list[ExperimentRun]:
        """Az összes elérhető futás (eredménysorokkal együtt)."""

    @abstractmethod
    def get_run(self, run_id: str) -> ExperimentRun:
        """Egy futás azonosító alapján; ha nincs ilyen, `NotFoundError`."""


class ITradeRepository(ABC):
    """A kereskedési napló tárolója."""

    @abstractmethod
    def list(self) -> list[Trade]:
        """Az összes ügylet, a legújabb belépéssel elöl."""

    @abstractmethod
    def get(self, trade_id: int) -> Trade:
        """Egy ügylet; ha nincs ilyen, `NotFoundError`."""

    @abstractmethod
    def add(self, trade: Trade) -> Trade:
        """Új ügylet mentése; a visszaadott példány már azonosítóval rendelkezik."""

    @abstractmethod
    def update(self, trade: Trade) -> Trade:
        """Meglévő ügylet felülírása."""

    @abstractmethod
    def delete(self, trade_id: int) -> None:
        """Ügylet törlése; ha nincs ilyen, `NotFoundError`."""


class IAlertRuleRepository(ABC):
    """Az értesítési szabályok tárolója."""

    @abstractmethod
    def list(self) -> list[AlertRule]:
        """Az összes szabály, létrehozás szerint."""

    @abstractmethod
    def get(self, rule_id: int) -> AlertRule:
        """Egy szabály; ha nincs ilyen, `NotFoundError`."""

    @abstractmethod
    def add(self, rule: AlertRule) -> AlertRule:
        """Új szabály mentése azonosítóval."""

    @abstractmethod
    def update(self, rule: AlertRule) -> AlertRule:
        """Szabály felülírása."""

    @abstractmethod
    def delete(self, rule_id: int) -> None:
        """Szabály törlése; ha nincs ilyen, `NotFoundError`."""
