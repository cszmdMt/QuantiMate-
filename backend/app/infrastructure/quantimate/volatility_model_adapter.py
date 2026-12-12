"""LightGBM volatilitás-modell a mag `train_gbdt_quantiles` tanítójával (`IVolatilityModel`).

* Cél: a következő napi variancia logaritmusa (éjszakai² + Rogers–Satchell —
  ugyanaz a „megfigyelt” variancia, mint a protokoll volatilitás-sávjaiban).
* Jellemzők (csak múlt): log napi variancia, 5 és 21 napos átlagának logja
  (HAR-szerkezet) és az abszolút log-hozam.
* Tanítás: az utolsó ~3 év, CSAK az origóig lezárult célnapokkal; a végén 20 %
  validáció (1 napos rés) early stoppinghoz — a mag determinisztikus beállításaival.
* Hetente újratanul; közben a befagyasztott modell fájlból jósol.
* A log-tér mediánjáról Duan-féle smearing faktorral térünk vissza a variancia
  várható értékére (validációs reziduumokból).
* A validációs QLIKE-ot az EWMA-referenciával együtt a metaadatokba írjuk — a
  felület ebből mutatja, jobb-e a modell az egyszerű referenciánál.

A `quantimate` és a `lightgbm` importja lusta (függvényen belül).
"""

from __future__ import annotations

import json
import math
from datetime import date
from pathlib import Path

from app.domain.entities.daily_forecast import DailyBar, VolatilityModelForecast
from app.domain.ports.providers import IVolatilityModel
from app.domain.services.baseline_forecaster import daily_variances, ewma_sigmas

MODEL_ID = "lgbm-har-v1"
FEATURE_NAMES = ("log_v", "log_v5", "log_v21", "abs_ret")
WARMUP = 21
VARIANCE_FLOOR = 1e-10
VALIDATION_SHARE = 0.2


def volatility_dataset(bars: list[DailyBar]) -> tuple[list[list[float]], list[float | None], list[float]]:
    """Jellemzők minden t ≥ 21 napra, cél: log v_{t+1} (az utolsó napnál None), és az EWMA σ_t."""
    variances = daily_variances(bars)
    sigmas = ewma_sigmas(variances)
    features, targets, reference = [], [], []
    for t in range(WARMUP, len(bars)):
        mean5 = sum(variances[t - 4: t + 1]) / 5
        mean21 = sum(variances[t - 20: t + 1]) / 21
        features.append(
            [
                math.log(max(variances[t], VARIANCE_FLOOR)),
                math.log(max(mean5, VARIANCE_FLOOR)),
                math.log(max(mean21, VARIANCE_FLOOR)),
                abs(math.log(bars[t].close / bars[t - 1].close)),
            ]
        )
        targets.append(math.log(max(variances[t + 1], VARIANCE_FLOOR)) if t + 1 < len(bars) else None)
        reference.append(sigmas[t])
    return features, targets, reference


def qlike(realized_variance: float, predicted_variance: float) -> float:
    ratio = realized_variance / max(predicted_variance, VARIANCE_FLOOR)
    return ratio - math.log(max(ratio, VARIANCE_FLOOR)) - 1


class LightGbmVolatilityModel(IVolatilityModel):
    def __init__(self, model_dir: Path, retrain_days: int = 7, window: int = 756) -> None:
        self._dir = model_dir
        self._retrain_days = retrain_days
        self._window = window

    def _paths(self, ticker: str) -> tuple[Path, Path]:
        return self._dir / f"{ticker}_vol_lgbm.txt", self._dir / f"{ticker}_vol_lgbm.json"

    def _needs_training(self, meta: dict | None, origin: date) -> bool:
        if not meta or meta.get("model") != MODEL_ID:
            return True
        trained_until = date.fromisoformat(meta["trained_until"])
        return trained_until > origin or (origin - trained_until).days >= self._retrain_days

    def forecast(self, ticker: str, bars: list[DailyBar]) -> VolatilityModelForecast | None:
        if len(bars) < WARMUP + 300:
            return None
        import lightgbm as lgb

        model_file, meta_file = self._paths(ticker)
        meta = json.loads(meta_file.read_text(encoding="utf-8")) if meta_file.exists() else None
        origin = bars[-1].day
        if self._needs_training(meta, origin) or not model_file.exists():
            meta = self._train(ticker, bars, model_file, meta_file)

        features, _, _ = volatility_dataset(bars)
        booster = lgb.Booster(model_file=str(model_file))
        log_variance = float(booster.predict([features[-1]])[0])
        sigma = math.sqrt(math.exp(log_variance) * meta["smearing"])
        return VolatilityModelForecast(sigma=sigma, model=MODEL_ID, trained_until=date.fromisoformat(meta["trained_until"]))

    def _train(self, ticker: str, bars: list[DailyBar], model_file: Path, meta_file: Path) -> dict:
        import numpy as np
        from quantimate.models.models_gbdt import train_gbdt_quantiles

        features, targets, reference = volatility_dataset(bars)
        # Csak lezárult cél (t+1 ≤ origó) és az utolsó ~3 év.
        usable = [i for i, target in enumerate(targets) if target is not None][-self._window:]
        X = np.asarray([features[i] for i in usable], dtype=float)
        Y = np.asarray([[targets[i]] for i in usable], dtype=float)
        split = int(len(usable) * (1 - VALIDATION_SHARE))
        train_pos = np.arange(0, split - 1)          # 1 napos rés a validáció előtt
        val_pos = np.arange(split, len(usable))
        model = train_gbdt_quantiles(X, Y, train_pos, val_pos, horizons=[1], quantiles=[0.5], seed=42)
        regressor = model.models[(1, 0.5)]

        # A booster közvetlen hívása (az sklearn-burok jellemzőnév-figyelmeztetése nélkül).
        predicted = regressor.booster_.predict(X[val_pos])
        residuals = Y[val_pos, 0] - predicted
        smearing = float(np.mean(np.exp(residuals)))
        realized = np.exp(Y[val_pos, 0])
        model_loss = float(np.mean([qlike(v, math.exp(p) * smearing) for v, p in zip(realized, predicted)]))
        ewma_loss = float(np.mean([qlike(v, reference[usable[i]] ** 2) for v, i in zip(realized, val_pos)]))

        self._dir.mkdir(parents=True, exist_ok=True)
        regressor.booster_.save_model(str(model_file))
        meta = {
            "model": MODEL_ID,
            "ticker": ticker,
            "trained_until": bars[-1].day.isoformat(),
            "features": list(FEATURE_NAMES),
            "n_train": int(len(train_pos)),
            "n_validation": int(len(val_pos)),
            "best_iteration": int(getattr(regressor, "best_iteration_", 0) or regressor.n_estimators),
            "smearing": smearing,
            "validation_qlike": {"model": model_loss, "ewma": ewma_loss},
        }
        meta_file.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
        return meta
