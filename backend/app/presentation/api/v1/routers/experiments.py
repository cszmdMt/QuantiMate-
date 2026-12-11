from typing import Annotated

from fastapi import APIRouter, Depends

from app.application.use_cases.compare_experiments import CompareExperiments
from app.application.use_cases.get_calibration import GetCalibration
from app.application.use_cases.get_model_selection import GetModelSelection
from app.application.use_cases.list_experiments import ListExperiments
from app.presentation.api.v1.schemas.mappers import (
    CalibrationReportSchema,
    ErrorSchema,
    ExperimentComparisonSchema,
    ExperimentSummarySchema,
    ModelSelectionSchema,
    calibration_to_schema,
    comparison_to_schema,
    selection_to_schema,
    summary_to_schema,
)
from app.presentation.di.fastapi_deps import (
    get_calibration,
    get_compare_experiments,
    get_list_experiments,
    get_model_selection,
)

router = APIRouter(prefix="/experiments", tags=["experiments"])


@router.get("", response_model=list[ExperimentSummarySchema], summary="Közzétett kísérleti futások")
def list_experiments(
    use_case: Annotated[ListExperiments, Depends(get_list_experiments)],
) -> list[ExperimentSummarySchema]:
    return [summary_to_schema(dto) for dto in use_case.execute()]


@router.get(
    "/{run_id}/comparison",
    response_model=ExperimentComparisonSchema,
    responses={404: {"model": ErrorSchema}},
    summary="V8 vs. V8.5 összehasonlítás sávonként",
)
def compare_experiment(
    run_id: str,
    use_case: Annotated[CompareExperiments, Depends(get_compare_experiments)],
) -> ExperimentComparisonSchema:
    return comparison_to_schema(use_case.execute(run_id))


@router.get(
    "/{run_id}/selection",
    response_model=ModelSelectionSchema,
    responses={404: {"model": ErrorSchema}},
    summary="LightGBM-modellválasztások: jellemzőcsoport és fák száma sávonként",
)
def model_selection(
    run_id: str,
    use_case: Annotated[GetModelSelection, Depends(get_model_selection)],
) -> ModelSelectionSchema:
    return selection_to_schema(use_case.execute(run_id))


@router.get(
    "/{run_id}/calibration",
    response_model=CalibrationReportSchema,
    responses={404: {"model": ErrorSchema}},
    summary="Az előrejelzési sávok tényleges találati aránya (Wilson-intervallummal)",
)
def calibration(
    run_id: str,
    use_case: Annotated[GetCalibration, Depends(get_calibration)],
) -> CalibrationReportSchema:
    return calibration_to_schema(use_case.execute(run_id))
