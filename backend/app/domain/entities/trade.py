"""A felhasználó saját kereskedési naplójának entitásai (tiszta üzleti logika)."""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import date
from enum import Enum

from app.domain.exceptions import ValidationError


class Side(str, Enum):
    LONG = "long"
    SHORT = "short"


@dataclass(frozen=True, slots=True)
class Trade:
    """Egy ügylet: belépés, opcionális stop/cél, és (lezárás után) kilépés."""

    ticker: str
    side: Side
    entry_date: date
    entry_price: float
    quantity: float
    stop_price: float | None = None
    target_price: float | None = None
    exit_date: date | None = None
    exit_price: float | None = None
    notes: str = ""
    trade_id: int | None = None

    def __post_init__(self) -> None:
        if not self.ticker.strip():
            raise ValidationError("A ticker nem lehet üres.")
        if self.entry_price <= 0 or self.quantity <= 0:
            raise ValidationError("A belépési ár és a mennyiség legyen pozitív.")
        if self.stop_price is not None:
            wrong_side = self.stop_price >= self.entry_price if self.side is Side.LONG else self.stop_price <= self.entry_price
            if self.stop_price <= 0 or wrong_side:
                raise ValidationError("A stop-loss vételnél a belépő alatt, eladásnál fölötte legyen.")
        if (self.exit_price is None) != (self.exit_date is None):
            raise ValidationError("A kilépéshez dátum és ár is kell.")
        if self.exit_price is not None and self.exit_price <= 0:
            raise ValidationError("A kilépési ár legyen pozitív.")
        if self.exit_date is not None and self.exit_date < self.entry_date:
            raise ValidationError("A kilépés nem lehet korábbi a belépésnél.")

    @property
    def is_open(self) -> bool:
        return self.exit_price is None

    @property
    def direction(self) -> int:
        return 1 if self.side is Side.LONG else -1

    @property
    def pnl(self) -> float | None:
        """Realizált eredmény (USD); nyitott ügyletnél None."""
        if self.exit_price is None:
            return None
        return (self.exit_price - self.entry_price) * self.quantity * self.direction

    @property
    def return_pct(self) -> float | None:
        if self.exit_price is None:
            return None
        return (self.exit_price / self.entry_price - 1) * self.direction

    @property
    def initial_risk(self) -> float | None:
        """A stopig vállalt kockázat (USD) — ehhez mérjük az R-szorzót."""
        if self.stop_price is None:
            return None
        return abs(self.entry_price - self.stop_price) * self.quantity

    @property
    def r_multiple(self) -> float | None:
        """Hányszorosát nyerte/vesztette a vállalt kockázatnak (pl. +2R, −1R)."""
        if self.pnl is None or not self.initial_risk:
            return None
        return self.pnl / self.initial_risk

    def close(self, exit_date: date, exit_price: float) -> Trade:
        if not self.is_open:
            raise ValidationError("Az ügylet már le van zárva.")
        return replace(self, exit_date=exit_date, exit_price=exit_price)


@dataclass(frozen=True, slots=True)
class JournalStats:
    """Összesítés a lezárt ügyletekből — a felhasználó saját fegyelmének tükre."""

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
    rule_breaks: int = 0
    notes: list[str] = field(default_factory=list)

    @classmethod
    def from_trades(cls, trades: list[Trade]) -> JournalStats:
        closed = [t for t in trades if not t.is_open]
        wins = [t for t in closed if (t.pnl or 0) > 0]
        losses = [t for t in closed if (t.pnl or 0) < 0]
        gross_win = sum(t.pnl for t in wins)
        gross_loss = -sum(t.pnl for t in losses)
        r_values = [t.r_multiple for t in closed if t.r_multiple is not None]
        # „Szabályszegés”: a veszteség jóval nagyobb lett, mint a stopig vállalt kockázat.
        rule_breaks = sum(1 for t in closed if t.r_multiple is not None and t.r_multiple < -1.2)
        notes = []
        if trades and sum(1 for t in trades if t.stop_price is None) / len(trades) > 0.5:
            notes.append("Az ügyletek több mint felénél nincs stop-loss — így a kockázat nem mérhető.")
        if rule_breaks:
            notes.append(f"{rule_breaks} ügyletnél a veszteség jóval meghaladta a stopig vállalt kockázatot.")
        return cls(
            total=len(trades),
            open=len(trades) - len(closed),
            closed=len(closed),
            wins=len(wins),
            losses=len(losses),
            win_rate=(len(wins) / len(closed)) if closed else None,
            total_pnl=sum(t.pnl for t in closed),
            average_r=(sum(r_values) / len(r_values)) if r_values else None,
            profit_factor=(gross_win / gross_loss) if gross_loss > 0 else None,
            with_stop_share=(sum(1 for t in trades if t.stop_price is not None) / len(trades)) if trades else None,
            largest_loss=min((t.pnl for t in losses), default=None),
            rule_breaks=rule_breaks,
            notes=notes,
        )
