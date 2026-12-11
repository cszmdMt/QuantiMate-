"""Előrejelzési horizont és célváltozó értékobjektumok."""

from dataclasses import dataclass
from enum import Enum

from app.domain.exceptions import ValidationError

SUPPORTED_HORIZONS: tuple[int, ...] = (1, 5, 21)


class Target(str, Enum):
    """Az előrejelzett mennyiség."""

    PRICE = "price"
    VOLATILITY = "volatility"

    @property
    def loss_metric(self) -> str:
        """A sáv elsődleges veszteségmértéke (mindkettőnél: kisebb = jobb)."""
        return "MAPE %" if self is Target.PRICE else "QLIKE"


@dataclass(frozen=True, slots=True)
class Horizon:
    """Kereskedési napokban mért előrejelzési horizont (1, 5 vagy 21)."""

    sessions: int

    def __post_init__(self) -> None:
        if self.sessions not in SUPPORTED_HORIZONS:
            raise ValidationError(
                f"Nem támogatott horizont: {self.sessions} (megengedett: {SUPPORTED_HORIZONS})"
            )

    @property
    def label(self) -> str:
        return f"{self.sessions}D"


@dataclass(frozen=True, slots=True)
class Band:
    """Kísérleti sáv: célváltozó × horizont (pl. ár × 5 nap)."""

    target: Target
    horizon: Horizon

    @property
    def key(self) -> str:
        return f"{self.target.value}_h{self.horizon.sessions:02d}"
