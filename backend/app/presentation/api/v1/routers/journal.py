from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel, Field

from app.application.use_cases.manage_journal import ManageJournal, NewTradeCommand
from app.domain.entities.trade import JournalStats, Trade
from app.presentation.api.v1.schemas.mappers import ErrorSchema
from app.presentation.di.fastapi_deps import get_manage_journal

router = APIRouter(prefix="/journal", tags=["journal"])


class TradeIn(BaseModel):
    ticker: str = Field(min_length=1, max_length=12)
    side: Literal["long", "short"] = "long"
    entry_date: date
    entry_price: float = Field(gt=0)
    quantity: float = Field(gt=0)
    stop_price: float | None = Field(default=None, gt=0)
    target_price: float | None = Field(default=None, gt=0)
    notes: str = Field(default="", max_length=2000)


class TradeClose(BaseModel):
    exit_date: date
    exit_price: float = Field(gt=0)


class TradeOut(BaseModel):
    id: int
    ticker: str
    side: str
    entry_date: date
    entry_price: float
    quantity: float
    stop_price: float | None
    target_price: float | None
    exit_date: date | None
    exit_price: float | None
    notes: str
    is_open: bool
    pnl: float | None
    return_pct: float | None
    initial_risk: float | None
    r_multiple: float | None


class StatsOut(BaseModel):
    total: int
    open: int
    closed: int
    wins: int
    losses: int
    win_rate: float | None
    total_pnl: float
    average_r: float | None
    profit_factor: float | None
    with_stop_share: float | None
    largest_loss: float | None
    rule_breaks: int
    notes: list[str]


def _out(trade: Trade) -> TradeOut:
    return TradeOut(
        id=trade.trade_id,
        ticker=trade.ticker,
        side=trade.side.value,
        entry_date=trade.entry_date,
        entry_price=trade.entry_price,
        quantity=trade.quantity,
        stop_price=trade.stop_price,
        target_price=trade.target_price,
        exit_date=trade.exit_date,
        exit_price=trade.exit_price,
        notes=trade.notes,
        is_open=trade.is_open,
        pnl=trade.pnl,
        return_pct=trade.return_pct,
        initial_risk=trade.initial_risk,
        r_multiple=trade.r_multiple,
    )


Journal = Annotated[ManageJournal, Depends(get_manage_journal)]
ERRORS = {404: {"model": ErrorSchema}, 422: {"model": ErrorSchema}}


@router.get("/trades", response_model=list[TradeOut], summary="Az összes ügylet")
def list_trades(journal: Journal) -> list[TradeOut]:
    return [_out(trade) for trade in journal.list_trades()]


@router.post("/trades", response_model=TradeOut, status_code=status.HTTP_201_CREATED, responses=ERRORS)
def record_trade(payload: TradeIn, journal: Journal) -> TradeOut:
    return _out(journal.record(NewTradeCommand(**payload.model_dump())))


@router.patch("/trades/{trade_id}/close", response_model=TradeOut, responses=ERRORS, summary="Ügylet lezárása")
def close_trade(trade_id: int, payload: TradeClose, journal: Journal) -> TradeOut:
    return _out(journal.close(trade_id, payload.exit_date, payload.exit_price))


@router.delete("/trades/{trade_id}", status_code=status.HTTP_204_NO_CONTENT, responses=ERRORS)
def delete_trade(trade_id: int, journal: Journal) -> Response:
    journal.delete(trade_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/stats", response_model=StatsOut, summary="Összesítés a lezárt ügyletekből")
def journal_stats(journal: Journal) -> StatsOut:
    stats: JournalStats = journal.stats()
    return StatsOut(**{name: getattr(stats, name) for name in StatsOut.model_fields})
