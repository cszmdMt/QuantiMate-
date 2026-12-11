"""Use case: a közzétett kísérleti futások listája."""

from app.application.dto.experiment_dto import BandRefDTO, ExperimentSummaryDTO
from app.domain.entities.experiment import ExperimentRun
from app.domain.ports.repositories import IExperimentRepository


def to_summary(run: ExperimentRun) -> ExperimentSummaryDTO:
    return ExperimentSummaryDTO(
        run_id=run.run_id,
        title=run.title,
        schema=run.schema,
        versions=run.versions,
        seeds=run.seeds,
        date_pairs=run.date_pairs,
        experiment_ids=list(run.experiment_ids),
        snapshot_ids=list(run.snapshot_ids),
        bands=[
            BandRefDTO(key=b.band.key, target=b.band.target.value, horizon=b.band.horizon.sessions)
            for b in run.bands
        ],
    )


class ListExperiments:
    def __init__(self, repository: IExperimentRepository) -> None:
        self._repository = repository

    def execute(self) -> list[ExperimentSummaryDTO]:
        return [to_summary(run) for run in self._repository.list_runs()]
