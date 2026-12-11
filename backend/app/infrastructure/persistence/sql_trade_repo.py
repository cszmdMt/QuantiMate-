"""SQLite-alapú `ITradeRepository`."""

from __future__ import annotations

from datetime import date

from app.domain.entities.trade import Side, Trade
from app.domain.exceptions import NotFoundError
from app.domain.ports.repositories import ITradeRepository
from app.infrastructure.persistence.database import SqliteDatabase

COLUMNS = "id, ticker, side, entry_date, entry_price, quantity, stop_price, target_price, exit_date, exit_price, notes"


def _to_trade(row) -> Trade:
    return Trade(
        trade_id=row["id"],
        ticker=row["ticker"],
        side=Side(row["side"]),
        entry_date=date.fromisoformat(row["entry_date"]),
        entry_price=row["entry_price"],
        quantity=row["quantity"],
        stop_price=row["stop_price"],
        target_price=row["target_price"],
        exit_date=date.fromisoformat(row["exit_date"]) if row["exit_date"] else None,
        exit_price=row["exit_price"],
        notes=row["notes"] or "",
    )


def _values(trade: Trade) -> tuple:
    return (
        trade.ticker,
        trade.side.value,
        trade.entry_date.isoformat(),
        trade.entry_price,
        trade.quantity,
        trade.stop_price,
        trade.target_price,
        trade.exit_date.isoformat() if trade.exit_date else None,
        trade.exit_price,
        trade.notes,
    )


class SqlTradeRepository(ITradeRepository):
    def __init__(self, database: SqliteDatabase) -> None:
        self._db = database

    def list(self) -> list[Trade]:
        with self._db.connect() as connection:
            rows = connection.execute(f"SELECT {COLUMNS} FROM trades ORDER BY entry_date DESC, id DESC").fetchall()
        return [_to_trade(row) for row in rows]

    def get(self, trade_id: int) -> Trade:
        with self._db.connect() as connection:
            row = connection.execute(f"SELECT {COLUMNS} FROM trades WHERE id = ?", (trade_id,)).fetchone()
        if row is None:
            raise NotFoundError(f"Nincs ilyen ügylet: {trade_id}")
        return _to_trade(row)

    def add(self, trade: Trade) -> Trade:
        with self._db.connect() as connection:
            cursor = connection.execute(
                "INSERT INTO trades (ticker, side, entry_date, entry_price, quantity, stop_price, target_price,"
                " exit_date, exit_price, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                _values(trade),
            )
            new_id = cursor.lastrowid
        return self.get(new_id)

    def update(self, trade: Trade) -> Trade:
        if trade.trade_id is None:
            raise NotFoundError("Azonosító nélküli ügylet nem frissíthető.")
        with self._db.connect() as connection:
            cursor = connection.execute(
                "UPDATE trades SET ticker = ?, side = ?, entry_date = ?, entry_price = ?, quantity = ?, stop_price = ?,"
                " target_price = ?, exit_date = ?, exit_price = ?, notes = ? WHERE id = ?",
                (*_values(trade), trade.trade_id),
            )
            if cursor.rowcount == 0:
                raise NotFoundError(f"Nincs ilyen ügylet: {trade.trade_id}")
        return self.get(trade.trade_id)

    def delete(self, trade_id: int) -> None:
        with self._db.connect() as connection:
            cursor = connection.execute("DELETE FROM trades WHERE id = ?", (trade_id,))
            if cursor.rowcount == 0:
                raise NotFoundError(f"Nincs ilyen ügylet: {trade_id}")
