"""Use case-ek: a kereskedési napló kezelése és összesítése."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from app.domain.entities.trade import JournalStats, Side, Trade
from app.domain.exceptions import ValidationError
from app.domain.ports.repositories import ITradeRepository


@dataclass(frozen=True, slots=True)
class NewTradeCommand:
    ticker: str
    side: str
    entry_date: date
    entry_price: float
    quantity: float
    stop_price: float | None = None
    target_price: float | None = None
    notes: str = ""


class ManageJournal:
    def __init__(self, repository: ITradeRepository) -> None:
        self._repository = repository

    def list_trades(self) -> list[Trade]:
        return self._repository.list()

    def record(self, command: NewTradeCommand) -> Trade:
        try:
            side = Side(command.side)
        except ValueError as error:
            raise ValidationError("Az irány 'long' vagy 'short' lehet.") from error
        trade = Trade(
            ticker=command.ticker.strip().upper(),
            side=side,
            entry_date=command.entry_date,
            entry_price=command.entry_price,
            quantity=command.quantity,
            stop_price=command.stop_price,
            target_price=command.target_price,
            notes=command.notes.strip(),
        )
        return self._repository.add(trade)

    def close(self, trade_id: int, exit_date: date, exit_price: float) -> Trade:
        trade = self._repository.get(trade_id)
        return self._repository.update(trade.close(exit_date, exit_price))

    def delete(self, trade_id: int) -> None:
        self._repository.delete(trade_id)

    def stats(self) -> JournalStats:
        return JournalStats.from_trades(self._repository.list())
