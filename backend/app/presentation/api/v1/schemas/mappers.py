"""Pydantic API sémák és DTO → séma leképezések (a HTTP-szerződés egy helyen)."""

from __future__ import annotations

from pydantic import BaseModel, Field

from app.application.dto.experiment_dto import (
    BandComparisonDTO,
    ExperimentComparisonDTO,
    CalibrationReportDTO,
    CoverageDTO,
    ExperimentSummaryDTO,
    ModelSelectionDTO,
)
from app.application.use_cases.check_health import HealthReport


class ComponentSchema(BaseModel):
    id: str
    name: str
    state: str = Field(description="live | on_call | offline")
    detail: str


class HealthSchema(BaseModel):
    status: str
    version: str
    linked: int
    components: list[ComponentSchema]


class BandRefSchema(BaseModel):
    key: str
    target: str
    horizon: int


class ExperimentSummarySchema(BaseModel):
    id: str
    title: str
    schema_version: int
    versions: list[str]
    seeds: int
    date_pairs: int
    experiment_ids: list[str]
    snapshot_ids: list[str]
    bands: list[BandRefSchema]


class VersionMetricsSchema(BaseModel):
    version: str
    pairs: int
    mean_loss: float
    mean_reference_loss: float
    improvement_vs_reference: float
    reference_win_rate: float
    reference_tie_rate: float
    direction_hit_rate: float | None


class PairPointSchema(BaseModel):
    pair_id: int
    forecast_date: str
    reference_loss: float
    losses: dict[str, float]


class BandComparisonSchema(BaseModel):
    key: str
    target: str
    horizon: int
    loss_metric: str
    versions: list[VersionMetricsSchema]
    lower_loss_version: str | None
    loss_delta: float | None
    pairs: list[PairPointSchema]


class ExperimentComparisonSchema(BaseModel):
    experiment: ExperimentSummarySchema
    bands: list[BandComparisonSchema]


class VersionSelectionSchema(BaseModel):
    version: str
    runs: int
    median_trees: int
    tree_free_share: float
    arms: dict[str, int] = Field(description="választott jellemzőcsoport → futások száma")
    trees: dict[str, int] = Field(description="LightGBM-fák száma → futások száma (0 = naiv, nincs fa)")
    configs: dict[str, int]
    combines: dict[str, int]


class BandSelectionSchema(BaseModel):
    key: str
    target: str
    horizon: int
    versions: list[VersionSelectionSchema]


class ModelSelectionSchema(BaseModel):
    id: str
    bands: list[BandSelectionSchema]


class CoverageSchema(BaseModel):
    nominal: float
    pairs: int = Field(description="független megfigyelések (dátumpárok) száma")
    rate: float
    ci_low: float
    ci_high: float
    honest: bool = Field(description="a névleges szint a Wilson-intervallumon belül van-e")


class VersionCalibrationSchema(BaseModel):
    version: str
    calibrated_90: CoverageSchema | None
    calibrated_50: CoverageSchema | None
    raw_90: CoverageSchema | None
    raw_50: CoverageSchema | None


class BandCalibrationSchema(BaseModel):
    key: str
    target: str
    horizon: int
    versions: list[VersionCalibrationSchema]


class CalibrationReportSchema(BaseModel):
    id: str
    bands: list[BandCalibrationSchema]


class ErrorSchema(BaseModel):
    code: str
    message: str


def health_to_schema(report: HealthReport) -> HealthSchema:
    return HealthSchema(
        status=report.status,
        version=report.version,
        linked=report.linked,
        components=[
            ComponentSchema(id=c.component_id, name=c.name, state=c.state.value, detail=c.detail)
            for c in report.components
        ],
    )


def summary_to_schema(dto: ExperimentSummaryDTO) -> ExperimentSummarySchema:
    return ExperimentSummarySchema(
        id=dto.run_id,
        title=dto.title,
        schema_version=dto.schema,
        versions=dto.versions,
        seeds=dto.seeds,
        date_pairs=dto.date_pairs,
        experiment_ids=dto.experiment_ids,
        snapshot_ids=dto.snapshot_ids,
        bands=[BandRefSchema(key=b.key, target=b.target, horizon=b.horizon) for b in dto.bands],
    )


def _band_to_schema(dto: BandComparisonDTO) -> BandComparisonSchema:
    return BandComparisonSchema(
        key=dto.key,
        target=dto.target,
        horizon=dto.horizon,
        loss_metric=dto.loss_metric,
        versions=[VersionMetricsSchema(**vars_slots(v)) for v in dto.versions],
        lower_loss_version=dto.lower_loss_version,
        loss_delta=dto.loss_delta,
        pairs=[PairPointSchema(**vars_slots(p)) for p in dto.pairs],
    )


def comparison_to_schema(dto: ExperimentComparisonDTO) -> ExperimentComparisonSchema:
    return ExperimentComparisonSchema(
        experiment=summary_to_schema(dto.experiment),
        bands=[_band_to_schema(b) for b in dto.bands],
    )


def selection_to_schema(dto: ModelSelectionDTO) -> ModelSelectionSchema:
    return ModelSelectionSchema(
        id=dto.run_id,
        bands=[
            BandSelectionSchema(
                key=band.key,
                target=band.target,
                horizon=band.horizon,
                versions=[
                    VersionSelectionSchema(
                        version=v.version,
                        runs=v.runs,
                        median_trees=v.median_trees,
                        tree_free_share=v.tree_free_share,
                        arms=v.arms,
                        trees={str(k): n for k, n in v.trees.items()},
                        configs=v.configs,
                        combines=v.combines,
                    )
                    for v in band.versions
                ],
            )
            for band in dto.bands
        ],
    )


def _coverage(dto: CoverageDTO | None) -> CoverageSchema | None:
    return CoverageSchema(**vars_slots(dto)) if dto else None


def calibration_to_schema(dto: CalibrationReportDTO) -> CalibrationReportSchema:
    return CalibrationReportSchema(
        id=dto.run_id,
        bands=[
            BandCalibrationSchema(
                key=band.key,
                target=band.target,
                horizon=band.horizon,
                versions=[
                    VersionCalibrationSchema(
                        version=v.version,
                        calibrated_90=_coverage(v.calibrated_90),
                        calibrated_50=_coverage(v.calibrated_50),
                        raw_90=_coverage(v.raw_90),
                        raw_50=_coverage(v.raw_50),
                    )
                    for v in band.versions
                ],
            )
            for band in dto.bands
        ],
    )


def vars_slots(obj) -> dict:
    """`slots=True` dataclass mezői szótárként (a `vars()` ott nem működik)."""
    return {name: getattr(obj, name) for name in obj.__dataclass_fields__}
