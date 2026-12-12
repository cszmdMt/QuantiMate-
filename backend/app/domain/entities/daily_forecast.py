"""A napi (0. szintű) előrejelzés entitásai.

A naplóba HOZAMOKAT írunk (log-hozam kvantilisek) az induló ár mellé: az
árfolyamsor osztalék/split-korrigált, ezért egy későbbi split az abszolút
árakat átírná, a hozamokat viszont nem.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date
from enum import Enum

QUANTILE_LEVELS: tuple[float, ...] = (0.05, 0.25, 0.5, 0.75, 0.95)
HORIZONS: tuple[int, ...] = (1, 5, 21)
MODEL_ID = "tier0-naive-ewma-conformal"


class ForecastMode(str, Enum):
    """Mikor készült az előrejelzés — csak a `live` számít valódi, előre rögzített becslésnek."""

    LIVE = "live"          # a következő nyitás ELŐTT készült
    CATCHUP = "catchup"    # kimaradt nap pótlása, utólag (a cél már megtörténhetett)
    BACKFILL = "backfill"  # egyszeri visszamenőleges feltöltés


@dataclass(frozen=True, slots=True)
class DailyBar:
    """Egy lezárt kereskedési nap korrigált OHLC adata."""

    day: date
    open: float
    high: float
    low: float
    close: float

    def __post_init__(self) -> None:
        if min(self.open, self.high, self.low, self.close) <= 0:
            raise ValueError(f"Nem pozitív ár: {self.day}")


@dataclass(frozen=True, slots=True)
class HorizonForecast:
    horizon: int
    target_date: date
    sigma: float                         # σ·√h (log-hozam szórás a horizonton)
    log_quantiles: dict[float, float]    # kvantilisszint → log-hozam
    log_band90: tuple[float, float]
    log_band50: tuple[float, float]
    calibrated: bool                     # ACI-val kalibrált sáv (az 1 napos horizonton)

    def price(self, origin_close: float, log_return: float) -> float:
        return origin_close * math.exp(log_return)


@dataclass(frozen=True, slots=True)
class DailyForecast:
    ticker: str
    origin_date: date
    origin_close: float
    sigma_daily: float
    vol_ratio: float | None              # mai σ / az elmúlt év medián σ-ja
    psi: float | None                    # a normált hozamok eloszlás-eltolódása (drift)
    z_reference: tuple[float, float]     # |z| átlaga és szórása a referenciaablakban (CUSUM-hoz)
    alpha90: float
    alpha50: float
    horizons: tuple[HorizonForecast, ...]


# -- 1. szint: kiegészítések a legfrissebb előrejelzéshez ------------------------------


@dataclass(frozen=True, slots=True)
class RegimeReading:
    """HMM-rezsim (statisztikai klaszter, nem irányjóslat) a forward-szűrt valószínűségből."""

    state: str          # 'turbulent' | 'trend_up' | 'trend_down'
    label: str          # a mag saját címkéje (pl. „Turbulens”)
    probability: float


@dataclass(frozen=True, slots=True)
class EarningsEvent:
    day: date
    days_until: int     # naptári napok az origótól
    source: str         # 'yahoo' (eseménynaptár) | 'estimate' (a SEC-ütemből becsülve)


@dataclass(frozen=True, slots=True)
class VolatilityModelForecast:
    """A következő napi σ a betanított (befagyasztott) modellből."""

    sigma: float
    model: str
    trained_until: date
