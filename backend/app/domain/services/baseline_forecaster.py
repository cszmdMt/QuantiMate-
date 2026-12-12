"""0. szintű napi előrejelző — tiszta Python, gépi tanulás nélkül.

Módszer (a közzétett V8/V8.5 protokoll legegyszerűbb, ott is gyakran nyerő ágai):

* napi variancia: éjszakai log-hozam² + Rogers–Satchell (a protokoll
  `daily_variance` definíciója), ebből EWMA (λ = 0.94) → σ_t;
* ár: NAIV medián (holnap is a mai záró — az ármodell a tesztekben nem verte
  ezt), a sávok a múltbeli normált hozamok z = ln(C_{s+h}/C_s) / (σ_s·√h)
  empirikus kvantiliseiből;
* az 1 napos sáv adaptív konformális kalibrációval (ACI, γ = 0.005, mint a
  protokoll `price_bands.gamma`-ja) igazodik a tényleges találati arányhoz;
* drift: PSI a legutóbbi 60 nap és a korábbi ablak normált hozamai között.

Szivárgás-védelem: a `forecast` CSAK a kapott sávokat használja; a hívó felel
azért, hogy a `bars` az origó-nappal záruljon (a workflow ezt kikényszeríti).
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from app.domain.entities.daily_forecast import (
    HORIZONS,
    QUANTILE_LEVELS,
    DailyBar,
    DailyForecast,
    HorizonForecast,
)
from app.domain.exceptions import DataUnavailableError
from app.domain.value_objects.trading_calendar import next_trading_day

EWMA_LAMBDA = 0.94
EWMA_WARMUP = 20
Z_WINDOW = 750            # ~3 év normált hozam a kvantilisekhez
MIN_Z_SAMPLES = 250       # ennél kevesebb mintából nem adunk sávot
VOL_RATIO_WINDOW = 252    # „mennyire mozgalmas a mai nap az elmúlt évhez képest”
PSI_RECENT = 60
PSI_BINS = 10
ACI_GAMMA = 0.005
ACI_BOUNDS = {0.9: (0.005, 0.5), 0.5: (0.1, 0.9)}


def quantile(sorted_values: list[float], level: float) -> float:
    """Lineárisan interpolált empirikus kvantilis (a numpy 'linear' módszere)."""
    if not sorted_values:
        raise ValueError("Üres minta.")
    position = level * (len(sorted_values) - 1)
    lower = math.floor(position)
    upper = min(lower + 1, len(sorted_values) - 1)
    weight = position - lower
    return sorted_values[lower] * (1 - weight) + sorted_values[upper] * weight


def daily_variances(bars: list[DailyBar]) -> list[float]:
    """Éjszakai log-hozam² + Rogers–Satchell napi variancia (az első napon csak RS)."""
    out = []
    for index, bar in enumerate(bars):
        rs = (
            math.log(bar.high / bar.close) * math.log(bar.high / bar.open)
            + math.log(bar.low / bar.close) * math.log(bar.low / bar.open)
        )
        overnight = math.log(bar.open / bars[index - 1].close) ** 2 if index > 0 else 0.0
        out.append(max(0.0, rs) + overnight)
    return out


def ewma_sigmas(variances: list[float], lam: float = EWMA_LAMBDA) -> list[float]:
    """σ_t az EWMA-varianciából; σ_t csak a t. napig ismert adatot használja."""
    if len(variances) < EWMA_WARMUP:
        raise DataUnavailableError("Túl rövid árfolyamsor az EWMA-hoz.")
    variance = sum(variances[:EWMA_WARMUP]) / EWMA_WARMUP
    sigmas = []
    for value in variances:
        variance = lam * variance + (1 - lam) * value
        sigmas.append(math.sqrt(max(variance, 1e-12)))
    return sigmas


def normalized_returns(bars: list[DailyBar], sigmas: list[float], horizon: int, last_index: int) -> list[float]:
    """z_s = ln(C_{s+h}/C_s) / (σ_s·√h) minden olyan s-re, ahol s+h ≤ last_index."""
    scale = math.sqrt(horizon)
    start = max(EWMA_WARMUP, last_index - horizon - Z_WINDOW + 1)
    return [
        math.log(bars[s + horizon].close / bars[s].close) / (sigmas[s] * scale)
        for s in range(start, last_index - horizon + 1)
        if sigmas[s] > 0
    ]


def population_stability_index(reference: list[float], current: list[float], bins: int = PSI_BINS) -> float | None:
    if len(reference) < bins * 5 or len(current) < bins:
        return None
    ref_sorted = sorted(reference)
    edges = [quantile(ref_sorted, i / bins) for i in range(1, bins)]

    def shares(values: list[float]) -> list[float]:
        counts = [0] * bins
        for value in values:
            counts[sum(1 for edge in edges if value > edge)] += 1
        return [max(count / len(values), 1e-4) for count in counts]

    return sum((c - r) * math.log(c / r) for r, c in zip(shares(reference), shares(current)))


def aci_update(alpha: float, nominal: float, outside: bool) -> float:
    """Adaptív konformális lépés: α ← α + γ(α* − hiba), korlátok között."""
    target = 1 - nominal
    low, high = ACI_BOUNDS[nominal]
    return min(high, max(low, alpha + ACI_GAMMA * (target - (1.0 if outside else 0.0))))


@dataclass(frozen=True, slots=True)
class AciState:
    alpha90: float = 0.10
    alpha50: float = 0.50


class BaselineForecaster:
    """Determinisztikus 0. szintű előrejelző (egy origó-nap → 1/5/21 napos sávok)."""

    def forecast(self, ticker: str, bars: list[DailyBar], aci: AciState) -> DailyForecast:
        if len(bars) < MIN_Z_SAMPLES + max(HORIZONS) + EWMA_WARMUP:
            raise DataUnavailableError(f"{ticker}: túl rövid árfolyamsor ({len(bars)} nap).")
        last = len(bars) - 1
        origin = bars[last]
        sigmas = ewma_sigmas(daily_variances(bars))
        sigma = sigmas[last]

        horizons = []
        reference_z: list[float] = []
        for horizon in HORIZONS:
            z = normalized_returns(bars, sigmas, horizon, last)
            if len(z) < MIN_Z_SAMPLES:
                raise DataUnavailableError(f"{ticker}: kevés minta a {horizon} napos sávhoz.")
            z_sorted = sorted(z)
            scale = sigma * math.sqrt(horizon)
            log_q = {level: quantile(z_sorted, level) * scale for level in QUANTILE_LEVELS}
            log_q[0.5] = 0.0  # naiv medián: a modell irányt nem jósol
            calibrated = horizon == 1
            a90 = aci.alpha90 if calibrated else 0.10
            a50 = aci.alpha50 if calibrated else 0.50
            band90 = (quantile(z_sorted, a90 / 2) * scale, quantile(z_sorted, 1 - a90 / 2) * scale)
            band50 = (quantile(z_sorted, a50 / 2) * scale, quantile(z_sorted, 1 - a50 / 2) * scale)
            horizons.append(
                HorizonForecast(
                    horizon=horizon,
                    target_date=next_trading_day(origin.day, horizon),
                    sigma=scale,
                    log_quantiles=log_q,
                    log_band90=band90,
                    log_band50=band50,
                    calibrated=calibrated,
                )
            )
            if horizon == 1:
                reference_z = z

        recent = sorted(sigmas[max(0, last - VOL_RATIO_WINDOW + 1): last + 1])
        typical = quantile(recent, 0.5) if recent else None
        abs_ref = [abs(v) for v in reference_z[:-PSI_RECENT] or reference_z]
        mean_abs = sum(abs_ref) / len(abs_ref)
        sd_abs = math.sqrt(sum((v - mean_abs) ** 2 for v in abs_ref) / max(1, len(abs_ref) - 1))

        return DailyForecast(
            ticker=ticker,
            origin_date=origin.day,
            origin_close=origin.close,
            sigma_daily=sigma,
            vol_ratio=(sigma / typical) if typical else None,
            psi=population_stability_index(reference_z[:-PSI_RECENT], reference_z[-PSI_RECENT:]),
            z_reference=(mean_abs, sd_abs),
            alpha90=aci.alpha90,
            alpha50=aci.alpha50,
            horizons=tuple(horizons),
        )
