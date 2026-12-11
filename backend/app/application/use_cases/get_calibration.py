"""Use case: a közzétett előrejelzési sávok tényleges találati aránya (bizalmi mérő alapja)."""

from app.application.dto.experiment_dto import (
    BandCalibrationDTO,
    CalibrationReportDTO,
    CoverageDTO,
    VersionCalibrationDTO,
)
from app.domain.entities.experiment import CoverageSummary
from app.domain.ports.repositories import IExperimentRepository


def _dto(summary: CoverageSummary | None) -> CoverageDTO | None:
    if summary is None:
        return None
    return CoverageDTO(
        nominal=summary.nominal,
        pairs=summary.pairs,
        rate=summary.rate,
        ci_low=summary.ci_low,
        ci_high=summary.ci_high,
        honest=summary.honest,
    )


class GetCalibration:
    """Csak azokat a sávokat adja vissza, amelyekhez van sávtalálati adat."""

    def __init__(self, repository: IExperimentRepository) -> None:
        self._repository = repository

    def execute(self, run_id: str) -> CalibrationReportDTO:
        run = self._repository.get_run(run_id)
        bands = []
        for band in run.bands:
            versions = []
            for version, stats in sorted(band.calibrations.items()):
                entry = VersionCalibrationDTO(
                    version=version,
                    calibrated_90=_dto(stats.summary("inside_90", 0.9)),
                    calibrated_50=_dto(stats.summary("inside_50", 0.5)),
                    raw_90=_dto(stats.summary("raw_inside_90", 0.9)),
                    raw_50=_dto(stats.summary("raw_inside_50", 0.5)),
                )
                if entry.calibrated_90 or entry.raw_90:
                    versions.append(entry)
            if versions:
                bands.append(
                    BandCalibrationDTO(
                        key=band.band.key,
                        target=band.band.target.value,
                        horizon=band.band.horizon.sessions,
                        versions=versions,
                    )
                )
        return CalibrationReportDTO(run_id=run.run_id, bands=bands)
