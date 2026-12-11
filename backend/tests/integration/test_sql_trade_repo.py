from datetime import date

import pytest

from app.domain.entities.trade import Side, Trade
from app.domain.exceptions import NotFoundError
from app.infrastructure.persistence.database import SqliteDatabase
from app.infrastructure.persistence.sql_trade_repo import SqlTradeRepository


def test_round_trip_update_and_delete(tmp_path):
    repo = SqlTradeRepository(SqliteDatabase(tmp_path / "db" / "journal.sqlite"))
    saved = repo.add(Trade("NVDA", Side.LONG, date(2025, 1, 2), 100.0, 5, stop_price=95.0, notes="teszt"))
    assert saved.trade_id is not None
    assert repo.get(saved.trade_id) == saved

    closed = repo.update(saved.close(date(2025, 1, 6), 104.0))
    assert closed.exit_price == 104.0 and not closed.is_open
    assert [t.trade_id for t in repo.list()] == [saved.trade_id]

    repo.delete(saved.trade_id)
    assert repo.list() == []
    with pytest.raises(NotFoundError):
        repo.get(saved.trade_id)
    with pytest.raises(NotFoundError):
        repo.delete(saved.trade_id)
