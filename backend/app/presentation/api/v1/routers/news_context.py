"""Hírkörnyezet: a napi, hírekből készült kockázati értékelés (csak olvas)."""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.application.use_cases.read_news_context import HISTORY_DEFAULT, HISTORY_MAX, NewsContextQueries
from app.presentation.api.v1.schemas.mappers import ErrorSchema
from app.presentation.di.fastapi_deps import get_news_queries

router = APIRouter(prefix="/news-context", tags=["news context"])
Queries = Annotated[NewsContextQueries, Depends(get_news_queries)]
NOT_FOUND = {404: {"model": ErrorSchema}}


@router.get("/{ticker}", responses=NOT_FOUND, summary="A legfrissebb hírkörnyezet-értékelés (kockázat, nem irány)")
def latest_news_context(ticker: str, queries: Queries) -> dict[str, Any]:
    return queries.latest(ticker)


@router.get("/{ticker}/history", responses=NOT_FOUND, summary="A napi értékelések rövid előzménye, a legrégebbi elöl")
def news_context_history(
    ticker: str,
    queries: Queries,
    limit: Annotated[int, Query(ge=1, le=HISTORY_MAX)] = HISTORY_DEFAULT,
) -> list[dict[str, Any]]:
    return queries.history(ticker, limit)
