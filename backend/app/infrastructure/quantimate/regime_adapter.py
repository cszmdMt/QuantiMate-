"""HMM-rezsim a mag `quantimate.models.regimes` moduljával (`IRegimeEstimator`).

A mag forward-SZŰRT (kauzális) valószínűségeit használja, a `fit_hmm_scaled`
illesztéssel — a `fit_hmm`-et (V6 golden) nem érinti. A címkék a mag saját,
becsületes címkéi: a legmagasabb volatilitású állapot „Turbulens”, a másik
kettő átlaghozam szerint „Emelkedő/Csökkenő tendencia” — statisztikai
klaszter, NEM irányjóslat. A `quantimate` importja lusta (függvényen belül).
"""

from __future__ import annotations

import math

from app.domain.entities.daily_forecast import DailyBar, RegimeReading
from app.domain.ports.providers import IRegimeEstimator
from app.domain.services.baseline_forecaster import daily_variances

REGIME_STATES = {"Turbulens": "turbulent", "Emelkedő tendencia": "trend_up", "Csökkenő tendencia": "trend_down"}
VARIANCE_FLOOR = 1e-10


def regime_features(bars: list[DailyBar]) -> list[list[float]]:
    """Napi megfigyelések: [log-hozam, log napi variancia] — csak múltbeli adatból."""
    variances = daily_variances(bars)
    return [
        [math.log(bars[t].close / bars[t - 1].close), math.log(max(variances[t], VARIANCE_FLOOR))]
        for t in range(1, len(bars))
    ]


def regime_state(label: str) -> str:
    return REGIME_STATES.get(label, "normal")


class HmmRegimeEstimator(IRegimeEstimator):
    def __init__(self, window: int = 756, n_components: int = 3, seed: int = 42) -> None:
        self._window = window
        self._components = n_components
        self._seed = seed

    def estimate(self, ticker: str, bars: list[DailyBar]) -> RegimeReading | None:
        if len(bars) < 250:
            return None
        import numpy as np
        from quantimate.models.regimes import fit_hmm_scaled, hmm_filtered_proba, label_regimes

        observations = np.asarray(regime_features(bars[-(self._window + 1):]), dtype=float)
        model, center, scale = fit_hmm_scaled(observations, n_components=self._components, seed=self._seed)
        proba = hmm_filtered_proba(model, (observations - center) / scale)
        order, names = label_regimes(model)
        latest = proba[-1][order]
        best = int(np.argmax(latest))
        return RegimeReading(state=regime_state(names[best]), label=names[best], probability=float(latest[best]))
