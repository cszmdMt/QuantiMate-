"""Use case: két modellverzió (V8 vs. V8.5) összehasonlítása egy futás sávjaiban."""

from app.application.dto.experiment_dto import (
    BandComparisonDTO,
    ExperimentComparisonDTO,
    PairPointDTO,
    VersionMetricsDTO,
)
from app.application.use_cases.list_experiments import to_summary
from app.domain.entities.experiment import BandResult
from app.domain.ports.repositories import IExperimentRepository


class CompareExperiments:
    """A közzétett eredményekből leíró statisztikát készít.

    Csak olvas: döntést (modellválasztást) nem hoz, a „kisebb átlagos
    veszteség” jelzés nem szignifikanciateszt.
    """

    def __init__(self, repository: IExperimentRepository) -> None:
        self._repository = repository

    def execute(self, run_id: str) -> ExperimentComparisonDTO:
        run = self._repository.get_run(run_id)
        return ExperimentComparisonDTO(
            experiment=to_summary(run),
            bands=[self._compare_band(band) for band in run.bands],
        )

    @staticmethod
    def _compare_band(band: BandResult) -> BandComparisonDTO:
        versions = band.versions
        summaries = [band.summarize(v) for v in versions]
        metrics = [
            VersionMetricsDTO(
                version=s.version,
                pairs=s.pairs,
                mean_loss=s.mean_loss,
                mean_reference_loss=s.mean_reference_loss,
                improvement_vs_reference=s.improvement_vs_reference,
                reference_win_rate=s.reference_win_rate,
                reference_tie_rate=s.reference_tie_rate,
                direction_hit_rate=s.direction_hit_rate,
            )
            for s in summaries
        ]

        by_pair: dict[int, PairPointDTO] = {}
        for version in versions:
            for outcome in band.outcomes_for(version):
                point = by_pair.get(outcome.pair_id)
                if point is None:
                    point = PairPointDTO(
                        pair_id=outcome.pair_id,
                        forecast_date=outcome.forecast_date,
                        reference_loss=outcome.reference_loss,
                        losses={},
                    )
                    by_pair[outcome.pair_id] = point
                point.losses[version] = outcome.loss

        delta = summaries[-1].mean_loss - summaries[0].mean_loss if len(summaries) >= 2 else None
        return BandComparisonDTO(
            key=band.band.key,
            target=band.band.target.value,
            horizon=band.band.horizon.sessions,
            loss_metric=band.band.target.loss_metric,
            versions=metrics,
            lower_loss_version=band.lower_loss_version(),
            loss_delta=delta,
            pairs=[by_pair[k] for k in sorted(by_pair)],
        )
