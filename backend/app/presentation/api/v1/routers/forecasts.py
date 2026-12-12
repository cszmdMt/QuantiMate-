from typing import Annotated, Any

from fastapi import APIRouter, Depends

from app.application.use_cases.read_daily_forecast import DailyForecastQueries
from app.presentation.api.v1.schemas.mappers import ErrorSchema
from app.presentation.di.fastapi_deps import get_daily_queries

router = APIRouter(tags=["daily forecast"])
Queries = Annotated[DailyForecastQueries, Depends(get_daily_queries)]
NOT_FOUND = {404: {"model": ErrorSchema}}


@router.get("/tickers", summary="A követett tickerek és a legfrissebb előrejelzésük dátuma")
def tickers(queries: Queries) -> list[dict[str, Any]]:
    return queries.tickers()


@router.get("/forecasts/{ticker}/latest", responses=NOT_FOUND, summary="A legfrissebb napi előrejelzés (1/5/21 nap)")
def latest_forecast(ticker: str, queries: Queries) -> dict[str, Any]:
    return queries.latest_forecast(ticker)


@router.get("/briefing/{ticker}", responses=NOT_FOUND, summary="Napi összefoglaló a legfrissebb előrejelzésből")
def briefing(ticker: str, queries: Queries) -> dict[str, Any]:
    return queries.briefing(ticker)


@router.get("/ledger/status", responses=NOT_FOUND, summary="Az élő napló állapota: lánc, lefedettség, drift")
def ledger_status(queries: Queries, ticker: str = "NVDA") -> dict[str, Any]:
    return queries.ledger_status(ticker)


@router.get("/ledger/surface", responses=NOT_FOUND, summary="Volatilitás-felület: naponkénti sigma horizontonként, rezsimmel")
def ledger_surface(queries: Queries, ticker: str = "NVDA") -> dict[str, Any]:
    return queries.volatility_surface(ticker)
