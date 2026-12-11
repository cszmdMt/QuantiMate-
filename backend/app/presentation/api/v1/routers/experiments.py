from typing import Annotated

from fastapi import APIRouter, Depends

from app.application.use_cases.compare_experiments import CompareExperiments
from app.application.use_cases.list_experiments import ListExperiments
from app.presentation.api.v1.schemas.mappers import (
    ErrorSchema,
    ExperimentComparisonSchema,
    ExperimentSummarySchema,
    comparison_to_schema,
    summary_to_schema,
)
from app.presentation.di.fastapi_deps import get_compare_experiments, get_list_experiments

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
