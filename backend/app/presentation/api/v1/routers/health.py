from typing import Annotated

from fastapi import APIRouter, Depends

from app.application.use_cases.check_health import CheckHealth
from app.presentation.api.v1.schemas.mappers import HealthSchema, health_to_schema
from app.presentation.di.fastapi_deps import get_check_health

router = APIRouter(prefix="/health", tags=["health"])


@router.get("", response_model=HealthSchema, summary="Rendszerelemek állapota")
def read_health(use_case: Annotated[CheckHealth, Depends(get_check_health)]) -> HealthSchema:
    return health_to_schema(use_case.execute())
