"""Értesítési szabályok: mire figyeljen a rendszer a felhasználó helyett."""

from __future__ import annotations

from dataclasses import dataclass, replace
from datetime import datetime
from enum import Enum

from app.domain.exceptions import ValidationError


class AlertKind(str, Enum):
    REGIME_CHANGE = "regime_change"          # a piaci rezsim turbulensre vált
    EARNINGS_SOON = "earnings_soon"          # gyorsjelentés N napon belül
    DRIFT_ALARM = "drift_alarm"              # PSI/CUSUM drift-riasztás az élő naplóban
    BAND_BREACH = "band_breach"              # a záróár kilép a 90 %-os sávból
    VOLATILITY_ABOVE = "volatility_above"    # a várható napi ingadozás a küszöb fölé megy

    @property
    def needs_threshold(self) -> bool:
        return self in (AlertKind.EARNINGS_SOON, AlertKind.VOLATILITY_ABOVE)


class AlertChannel(str, Enum):
    IN_APP = "in_app"
    BROWSER = "browser"


@dataclass(frozen=True, slots=True)
class AlertRule:
    kind: AlertKind
    ticker: str
    created_at: datetime
    threshold: float | None = None
    channel: AlertChannel = AlertChannel.IN_APP
    enabled: bool = True
    rule_id: int | None = None

    def __post_init__(self) -> None:
        if not self.ticker.strip():
            raise ValidationError("A ticker nem lehet üres.")
        if self.kind.needs_threshold:
            if self.threshold is None or self.threshold <= 0:
                raise ValidationError("Ehhez a szabályhoz pozitív küszöb kell.")
            if self.kind is AlertKind.VOLATILITY_ABOVE and self.threshold >= 0.5:
                raise ValidationError("A napi ingadozás küszöbe tört szám (pl. 0.03 = 3 %).")
        elif self.threshold is not None:
            raise ValidationError("Ehhez a szabályhoz nem tartozik küszöb.")

    def toggled(self, enabled: bool) -> AlertRule:
        return replace(self, enabled=enabled)
