"""Tárolói portok (Repository minta) — a domain csak ezeket az interfészeket ismeri."""

from abc import ABC, abstractmethod

from app.domain.entities.experiment import ExperimentRun


class IExperimentRepository(ABC):
    """Közzétett kísérleti futások olvasása."""

    @abstractmethod
    def list_runs(self) -> list[ExperimentRun]:
        """Az összes elérhető futás (eredménysorokkal együtt)."""

    @abstractmethod
    def get_run(self, run_id: str) -> ExperimentRun:
        """Egy futás azonosító alapján; ha nincs ilyen, `NotFoundError`."""
