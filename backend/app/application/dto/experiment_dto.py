"""Az experiments use case-ek kimeneti DTO-i (keretrendszer-független dataclassok)."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class BandRefDTO:
    key: str
    target: str
    horizon: int


@dataclass(frozen=True, slots=True)
class ExperimentSummaryDTO:
    run_id: str
    title: str
    schema: int
    versions: list[str]
    seeds: int
    date_pairs: int
    experiment_ids: list[str]
    snapshot_ids: list[str]
    bands: list[BandRefDTO]


@dataclass(frozen=True, slots=True)
class VersionMetricsDTO:
    version: str
    pairs: int
    mean_loss: float
    mean_reference_loss: float
    improvement_vs_reference: float
    reference_win_rate: float
    reference_tie_rate: float
    direction_hit_rate: float | None


@dataclass(frozen=True, slots=True)
class PairPointDTO:
    pair_id: int
    forecast_date: str
    reference_loss: float
    losses: dict[str, float]


@dataclass(frozen=True, slots=True)
class BandComparisonDTO:
    key: str
    target: str
    horizon: int
    loss_metric: str
    versions: list[VersionMetricsDTO]
    lower_loss_version: str | None
    loss_delta: float | None  # utolsó verzió − első verzió átlagos vesztesége
    pairs: list[PairPointDTO]


@dataclass(frozen=True, slots=True)
class ExperimentComparisonDTO:
    experiment: ExperimentSummaryDTO
    bands: list[BandComparisonDTO]


@dataclass(frozen=True, slots=True)
class VersionSelectionDTO:
    version: str
    runs: int
    median_trees: int
    tree_free_share: float
    arms: dict[str, int]
    trees: dict[int, int]
    configs: dict[str, int]
    combines: dict[str, int]


@dataclass(frozen=True, slots=True)
class BandSelectionDTO:
    key: str
    target: str
    horizon: int
    versions: list[VersionSelectionDTO]


@dataclass(frozen=True, slots=True)
class ModelSelectionDTO:
    run_id: str
    bands: list[BandSelectionDTO]


@dataclass(frozen=True, slots=True)
class CoverageDTO:
    nominal: float
    pairs: int
    rate: float
    ci_low: float
    ci_high: float
    honest: bool


@dataclass(frozen=True, slots=True)
class VersionCalibrationDTO:
    version: str
    calibrated_90: CoverageDTO | None
    calibrated_50: CoverageDTO | None
    raw_90: CoverageDTO | None
    raw_50: CoverageDTO | None


@dataclass(frozen=True, slots=True)
class BandCalibrationDTO:
    key: str
    target: str
    horizon: int
    versions: list[VersionCalibrationDTO]


@dataclass(frozen=True, slots=True)
class CalibrationReportDTO:
    run_id: str
    bands: list[BandCalibrationDTO]
