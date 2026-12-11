"""Use case: a LightGBM-modellválasztások összesítése (jellemzőcsoport, fák száma)."""

from app.application.dto.experiment_dto import BandSelectionDTO, ModelSelectionDTO, VersionSelectionDTO
from app.domain.ports.repositories import IExperimentRepository


def _sorted_counts(counter) -> dict:
    return dict(sorted(counter.items(), key=lambda item: (-item[1], str(item[0]))))


class GetModelSelection:
    """Leíró statisztika a közzétett futások modellválasztásairól — csak olvas."""

    def __init__(self, repository: IExperimentRepository) -> None:
        self._repository = repository

    def execute(self, run_id: str) -> ModelSelectionDTO:
        run = self._repository.get_run(run_id)
        bands = []
        for band in run.bands:
            versions = [
                VersionSelectionDTO(
                    version=stats.version,
                    runs=stats.runs,
                    median_trees=stats.median_trees,
                    tree_free_share=stats.tree_free_share,
                    arms=_sorted_counts(stats.arms),
                    trees=dict(sorted(stats.trees.items())),
                    configs=_sorted_counts(stats.configs),
                    combines=_sorted_counts(stats.combines),
                )
                for _, stats in sorted(band.selections.items())
            ]
            bands.append(
                BandSelectionDTO(
                    key=band.band.key,
                    target=band.band.target.value,
                    horizon=band.band.horizon.sessions,
                    versions=versions,
                )
            )
        return ModelSelectionDTO(run_id=run.run_id, bands=bands)
