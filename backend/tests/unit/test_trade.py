from datetime import date

import pytest

from app.domain.entities.trade import JournalStats, Side, Trade
from app.domain.exceptions import ValidationError


def _trade(**overrides) -> Trade:
    values = dict(ticker="NVDA", side=Side.LONG, entry_date=date(2025, 1, 2), entry_price=100.0, quantity=10, stop_price=95.0)
    values.update(overrides)
    return Trade(**values)


def test_long_trade_pnl_and_r_multiple():
    closed = _trade().close(date(2025, 1, 9), 110.0)
    assert closed.pnl == pytest.approx(100.0)
    assert closed.return_pct == pytest.approx(0.10)
    assert closed.initial_risk == pytest.approx(50.0)
    assert closed.r_multiple == pytest.approx(2.0)


def test_short_trade_direction():
    short = _trade(side=Side.SHORT, stop_price=105.0).close(date(2025, 1, 3), 90.0)
    assert short.pnl == pytest.approx(100.0)
    assert short.r_multiple == pytest.approx(2.0)


@pytest.mark.parametrize(
    "overrides",
    [
        {"entry_price": 0},
        {"stop_price": 101.0},
        {"side": Side.SHORT, "stop_price": 99.0},
        {"exit_price": 101.0},
        {"exit_date": date(2024, 12, 1), "exit_price": 101.0},
        {"ticker": " "},
    ],
)
def test_invalid_trades_rejected(overrides):
    with pytest.raises(ValidationError):
        _trade(**overrides)


def test_cannot_close_twice():
    closed = _trade().close(date(2025, 1, 9), 110.0)
    with pytest.raises(ValidationError):
        closed.close(date(2025, 1, 10), 111.0)


def test_journal_stats():
    trades = [
        _trade().close(date(2025, 1, 9), 110.0),  # +100, +2R
        _trade().close(date(2025, 1, 9), 92.0),  # −80, −1.6R → szabályszegés
        _trade(stop_price=None),  # nyitott, stop nélkül
    ]
    stats = JournalStats.from_trades(trades)
    assert (stats.total, stats.open, stats.closed, stats.wins, stats.losses) == (3, 1, 2, 1, 1)
    assert stats.win_rate == pytest.approx(0.5)
    assert stats.total_pnl == pytest.approx(20.0)
    assert stats.average_r == pytest.approx(0.2)
    assert stats.profit_factor == pytest.approx(1.25)
    assert stats.rule_breaks == 1
    assert stats.largest_loss == pytest.approx(-80.0)
