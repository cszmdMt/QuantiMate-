"""Napi munkafolyamat: lezárt nap → előrejelzés a j+1. (és j+5, j+21.) napra → napló.

Önjavító: minden futás a napló utolsó origó-napja óta lezárt ÖSSZES
kereskedési napot sorban pótolja, és minden olyan korábbi előrejelzéshez,
amelynek a célnapja már lezárult, beírja a tényleges eredményt. Így ha a gép
napokig ki volt kapcsolva, a következő futás magától helyreállítja a láncot.

Szivárgás-védelem (a projekt alapelve): a d. napi előrejelzés CSAK a d. napig
lezárt árfolyamokat és a d. napig lezárult visszaméréseket (ACI) látja.
Őszinteség: csak a következő nyitás ELŐTT készült bejegyzés `live`; a pótolt
napok `catchup`, a kezdeti feltöltés `backfill` jelölést kap.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime, time, timezone
from zoneinfo import ZoneInfo

from app.domain.entities.daily_forecast import MODEL_ID, DailyBar, DailyForecast, ForecastMode
from app.domain.exceptions import DataUnavailableError
from app.domain.ports.providers import IDailyBarsProvider, IEarningsCalendar, IRegimeEstimator, IVolatilityModel
from app.domain.ports.repositories import IForecastLedger
from app.domain.services.baseline_forecaster import (
    EWMA_WARMUP,
    MIN_Z_SAMPLES,
    AciState,
    BaselineForecaster,
    aci_update,
    daily_variances,
)
from app.domain.value_objects.trading_calendar import next_trading_day

NEW_YORK = ZoneInfo("America/New_York")
MARKET_OPEN = time(9, 30)
SCHEMA_VERSION = 1
MIN_HISTORY = MIN_Z_SAMPLES + 21 + EWMA_WARMUP


@dataclass
class Enrichers:
    """Az 1. szint opcionális kiegészítői; bármelyik hiányozhat vagy hibázhat."""

    regime: IRegimeEstimator | None = None
    earnings: IEarningsCalendar | None = None
    volatility: IVolatilityModel | None = None


@dataclass
class RunReport:
    ticker: str
    last_session: str | None = None
    predictions: list[tuple[str, str]] = field(default_factory=list)  # (origin_date, mode)
    realizations: int = 0
    next_targets: dict[int, str] = field(default_factory=dict)
    enrichment: dict | None = None

    def summary(self) -> str:
        if not self.predictions and not self.realizations:
            text = f"{self.ticker}: a napló naprakész (utolsó lezárt nap: {self.last_session})."
        else:
            modes: dict[str, int] = {}
            for _, mode in self.predictions:
                modes[mode] = modes.get(mode, 0) + 1
            added = ", ".join(f"{count} {mode}" for mode, count in modes.items()) or "0"
            target = self.next_targets.get(1)
            text = (
                f"{self.ticker}: {len(self.predictions)} új előrejelzés ({added}), {self.realizations} visszamérés; "
                f"utolsó lezárt nap: {self.last_session}" + (f", következő célnap: {target}." if target else ".")
            )
        if self.enrichment:
            parts = [name for name in ("regime", "events", "vol_model") if self.enrichment.get(name)]
            errors = self.enrichment.get("errors") or {}
            text += f" Kiegészítés: {', '.join(parts) or 'nincs'}" + (f" (hiba: {', '.join(errors)})" if errors else "") + "."
        return text


def forecast_to_record(forecast: DailyForecast, mode: ForecastMode) -> dict:
    return {
        "type": "prediction",
        "schema": SCHEMA_VERSION,
        "model": MODEL_ID,
        "mode": mode.value,
        "ticker": forecast.ticker,
        "origin_date": forecast.origin_date.isoformat(),
        "origin_close": forecast.origin_close,
        "sigma_daily": forecast.sigma_daily,
        "vol_ratio": forecast.vol_ratio,
        "psi": forecast.psi,
        "z_reference": {"mean_abs": forecast.z_reference[0], "sd_abs": forecast.z_reference[1]},
        "aci": {"alpha90": forecast.alpha90, "alpha50": forecast.alpha50},
        "horizons": [
            {
                "horizon": h.horizon,
                "target_date": h.target_date.isoformat(),
                "sigma": h.sigma,
                "log_quantiles": {str(level): value for level, value in h.log_quantiles.items()},
                "log_band90": list(h.log_band90),
                "log_band50": list(h.log_band50),
                "calibrated": h.calibrated,
            }
            for h in forecast.horizons
        ],
    }


class DailyWorkflow:
    def __init__(
        self,
        provider: IDailyBarsProvider,
        ledger: IForecastLedger,
        forecaster: BaselineForecaster | None = None,
        clock: Callable[[], datetime] | None = None,
        enrichers: Enrichers | None = None,
    ) -> None:
        self._provider = provider
        self._ledger = ledger
        self._forecaster = forecaster or BaselineForecaster()
        self._clock = clock or (lambda: datetime.now(timezone.utc))
        self._enrichers = enrichers

    # -- Nyilvános belépési pont ------------------------------------------------

    def run(self, ticker: str, backfill_days: int = 0) -> RunReport:
        now = self._clock()
        bars = self._provider.completed_bars(ticker, now)
        if len(bars) < MIN_HISTORY:
            raise DataUnavailableError(f"{ticker}: kevés lezárt nap ({len(bars)}); legalább {MIN_HISTORY} kell.")
        index_by_day = {bar.day.isoformat(): i for i, bar in enumerate(bars)}
        last_index = len(bars) - 1
        report = RunReport(ticker=ticker, last_session=bars[-1].day.isoformat())

        existing = self._predictions(ticker)
        if existing:
            last_origin = max(record["origin_date"] for record in existing)
            if last_origin not in index_by_day:
                raise DataUnavailableError(
                    f"{ticker}: a napló utolsó napja ({last_origin}) nincs az árfolyamsorban — adatforrás-eltérés."
                )
            start = index_by_day[last_origin] + 1
        else:
            start = max(MIN_HISTORY - 1, last_index - max(0, backfill_days))

        live_deadline = datetime.combine(next_trading_day(bars[-1].day), MARKET_OPEN, NEW_YORK)
        for index in range(start, last_index + 1):
            report.realizations += self._resolve(ticker, bars, index_by_day, upto=index)
            if index == last_index and now < live_deadline:
                mode = ForecastMode.LIVE
            else:
                mode = ForecastMode.CATCHUP if existing else ForecastMode.BACKFILL
            forecast = self._forecaster.forecast(ticker, bars[: index + 1], self._aci_state(ticker))
            self._ledger.append(forecast_to_record(forecast, mode))
            report.predictions.append((forecast.origin_date.isoformat(), mode.value))
            if index == last_index:
                report.next_targets = {h.horizon: h.target_date.isoformat() for h in forecast.horizons}

        report.realizations += self._resolve(ticker, bars, index_by_day, upto=last_index)
        if self._enrichers:
            report.enrichment = self._enrich_latest(ticker, bars, index_by_day)
        return report

    def _enrich_latest(self, ticker: str, bars: list[DailyBar], index_by_day: dict[str, int]) -> dict | None:
        """1. szint: rezsim, gyorsjelentés és modell-σ a legfrissebb előrejelzéshez.

        Külön `enrichment` bejegyzésként fűzzük a lánchoz (a meglévő bejegyzés
        nem módosul), és csak egyszer. A kiegészítők CSAK az origóig tartó
        adatot kapják; egy hibás kiegészítő a többit nem akadályozza.
        """
        records = self._ledger.read()
        predictions = [r for r in records if r.get("type") == "prediction" and r.get("ticker") == ticker]
        if not predictions:
            return None
        latest = max(predictions, key=lambda r: r["origin_date"])
        if any(r.get("type") == "enrichment" and r.get("prediction_hash") == latest["hash"] for r in records):
            return None
        origin_index = index_by_day.get(latest["origin_date"])
        if origin_index is None:
            return None
        history = bars[: origin_index + 1]
        origin_day = history[-1].day
        record: dict = {
            "type": "enrichment",
            "schema": SCHEMA_VERSION,
            "ticker": ticker,
            "prediction_hash": latest["hash"],
            "origin_date": latest["origin_date"],
            "regime": None,
            "events": [],
            "vol_model": None,
            "errors": {},
        }
        steps = {
            "regime": lambda: self._enrichers.regime and self._enrichers.regime.estimate(ticker, history),
            "events": lambda: self._enrichers.earnings and self._enrichers.earnings.next_event(ticker, origin_day),
            "vol_model": lambda: self._enrichers.volatility and self._enrichers.volatility.forecast(ticker, history),
        }
        for name, step in steps.items():
            try:
                value = step()
            except Exception as error:  # noqa: BLE001 — a kiegészítés nem állíthatja meg a napi futást
                record["errors"][name] = f"{type(error).__name__}: {error}"[:300]
                continue
            if not value:
                continue
            if name == "regime":
                record["regime"] = {"state": value.state, "label": value.label, "probability": value.probability}
            elif name == "events":
                record["events"] = [
                    {"type": "earnings", "date": value.day.isoformat(), "days_until": value.days_until, "source": value.source}
                ]
            else:
                record["vol_model"] = {"sigma": value.sigma, "model": value.model, "trained_until": value.trained_until.isoformat()}
        self._ledger.append(record)
        return record

    # -- Belső lépések ------------------------------------------------------------

    def _predictions(self, ticker: str) -> list[dict]:
        return [r for r in self._ledger.read() if r.get("type") == "prediction" and r.get("ticker") == ticker]

    def _resolve(self, ticker: str, bars: list[DailyBar], index_by_day: dict[str, int], upto: int) -> int:
        """Visszamérés minden olyan (előrejelzés, horizont) párra, amelynek célnapja ≤ `upto`."""
        records = self._ledger.read()
        done = {(r["prediction_hash"], r["horizon"]) for r in records if r.get("type") == "realization"}
        added = 0
        for record in records:
            if record.get("type") != "prediction" or record.get("ticker") != ticker:
                continue
            origin_index = index_by_day.get(record["origin_date"])
            if origin_index is None:
                continue
            for horizon in record["horizons"]:
                h = horizon["horizon"]
                target_index = origin_index + h
                if target_index > upto or (record["hash"], h) in done:
                    continue
                realized = math.log(bars[target_index].close / bars[origin_index].close)
                lo90, hi90 = horizon["log_band90"]
                lo50, hi50 = horizon["log_band50"]
                extra = {}
                if h == 1:
                    # A célnap tényleges napi varianciája (éjszakai² + Rogers–Satchell) — a QLIKE-összevetéshez.
                    extra["realized_variance"] = daily_variances(bars[target_index - 1: target_index + 1])[-1]
                self._ledger.append(
                    {
                        **extra,
                        "type": "realization",
                        "schema": SCHEMA_VERSION,
                        "ticker": ticker,
                        "prediction_hash": record["hash"],
                        "mode": record["mode"],
                        "origin_date": record["origin_date"],
                        "horizon": h,
                        "target_date": bars[target_index].day.isoformat(),
                        "realized_log_return": realized,
                        "z": realized / horizon["sigma"] if horizon["sigma"] > 0 else None,
                        "inside90": lo90 <= realized <= hi90,
                        "inside50": lo50 <= realized <= hi50,
                    }
                )
                added += 1
        return added

    def _aci_state(self, ticker: str) -> AciState:
        """Az ACI-állapot újrajátszása az eddig lezárult 1 napos visszamérésekből."""
        realizations = sorted(
            (r for r in self._ledger.read() if r.get("type") == "realization" and r.get("ticker") == ticker and r["horizon"] == 1),
            key=lambda r: r["origin_date"],
        )
        alpha90, alpha50 = AciState().alpha90, AciState().alpha50
        for record in realizations:
            alpha90 = aci_update(alpha90, 0.9, outside=not record["inside90"])
            alpha50 = aci_update(alpha50, 0.5, outside=not record["inside50"])
        return AciState(alpha90=alpha90, alpha50=alpha50)
