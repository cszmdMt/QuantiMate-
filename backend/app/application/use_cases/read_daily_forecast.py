"""Use case-ek: a napi előrejelzési napló kiolvasása a webes felület számára.

Csak olvas; a `quantimate` csomagot nem használja. Az árakat az előrejelzés
pillanatában rögzített induló árból és a log-hozamokból számolja vissza.
"""

from __future__ import annotations

import math
import re
from collections.abc import Callable

from app.domain.entities.experiment import wilson_interval
from app.domain.exceptions import NotFoundError
from app.domain.ports.repositories import IForecastLedger

TICKER_PATTERN = re.compile(r"^[A-Z0-9.\-]{1,10}$")
CUSUM_K = 0.5
CUSUM_THRESHOLD = 5.0
CUSUM_RECENT = 20  # ennyi legutóbbi visszamérésen belüli riasztás számít „frissnek”
ENTRY_LIMIT = 60


def _price(origin_close: float, log_return: float) -> float:
    return origin_close * math.exp(log_return)


class DailyForecastQueries:
    def __init__(self, ledger_for: Callable[[str], IForecastLedger], allowed_tickers: list[str]) -> None:
        self._ledger_for = ledger_for
        self._allowed = {t.upper() for t in allowed_tickers}

    # -- közös segédek ------------------------------------------------------------

    def _ledger(self, ticker: str) -> IForecastLedger:
        symbol = ticker.upper()
        if not TICKER_PATTERN.match(symbol) or symbol not in self._allowed:
            raise NotFoundError(f"Ehhez a tickerhez nincs napi előrejelzés: {ticker!r}")
        return self._ledger_for(symbol)

    def _records(self, ticker: str) -> tuple[list[dict], list[dict], IForecastLedger]:
        ledger = self._ledger(ticker)
        records = ledger.read()
        predictions = [r for r in records if r.get("type") == "prediction" and r.get("ticker") == ticker.upper()]
        realizations = [r for r in records if r.get("type") == "realization" and r.get("ticker") == ticker.upper()]
        return predictions, realizations, ledger

    def _latest(self, ticker: str) -> dict:
        predictions, _, _ = self._records(ticker)
        if not predictions:
            raise NotFoundError(f"{ticker.upper()}: még nincs napi előrejelzés (a napi feladat még nem futott).")
        return max(predictions, key=lambda r: r["origin_date"])

    # -- végpontok adatai -----------------------------------------------------------

    def latest_forecast(self, ticker: str) -> dict:
        record = self._latest(ticker)
        close = record["origin_close"]
        horizons = []
        for h in record["horizons"]:
            quantiles = {level: _price(close, value) for level, value in h["log_quantiles"].items()}
            conformal = None
            if h.get("calibrated"):
                conformal = {
                    "lower_90": _price(close, h["log_band90"][0]),
                    "upper_90": _price(close, h["log_band90"][1]),
                    "lower_50": _price(close, h["log_band50"][0]),
                    "upper_50": _price(close, h["log_band50"][1]),
                }
            horizons.append({"horizon": h["horizon"], "target_date": h["target_date"], "quantiles": quantiles, "conformal": conformal})
        return {
            "ticker": record["ticker"],
            "origin_date": record["origin_date"],
            "origin_price": close,
            "model_version": record["model"],
            "mode": record["mode"],
            "horizons": horizons,
        }

    def briefing(self, ticker: str) -> dict:
        record = self._latest(ticker)
        close = record["origin_close"]
        return {
            "ticker": record["ticker"],
            "as_of": record["origin_date"],
            "last_close": close,
            "model_version": record["model"],
            "mode": record["mode"],
            "regime": None,  # a 0. szint rezsimet nem becsül (HMM: későbbi szint)
            "volatility": {"daily": record["sigma_daily"], "vs_typical": record.get("vol_ratio")},
            "horizons": [
                {
                    "horizon": h["horizon"],
                    "median": _price(close, h["log_quantiles"]["0.5"]),
                    "lower_90": _price(close, h["log_band90"][0]),
                    "upper_90": _price(close, h["log_band90"][1]),
                    "lower_50": _price(close, h["log_band50"][0]),
                    "upper_50": _price(close, h["log_band50"][1]),
                }
                for h in record["horizons"]
            ],
            "events": [],  # gyorsjelentés-naptár: későbbi szint (SEC-adat kell hozzá)
        }

    def ledger_status(self, ticker: str) -> dict:
        predictions, realizations, ledger = self._records(ticker)
        chain = ledger.verify()
        if not predictions:
            raise NotFoundError(f"{ticker.upper()}: a napló még üres (a napi feladat még nem futott).")
        by_hash = {p["hash"]: p for p in predictions}
        one_day = sorted((r for r in realizations if r["horizon"] == 1), key=lambda r: r["origin_date"])

        def coverage(rows: list[dict]) -> dict | None:
            if not rows:
                return None
            hits = sum(1 for r in rows if r["inside90"])
            low, high = wilson_interval(hits, len(rows))
            return {"nominal": 0.9, "realized": len(rows), "coverage": hits / len(rows), "ci": [low, high]}

        # Egyoldalú CUSUM a normált abszolút hibán; riasztás után nullázódik
        # (a szokásos eljárás), így egy régi riasztás nem ragad be örökre.
        cusum, value, alarms = [], 0.0, []
        for r in one_day:
            reference = by_hash.get(r["prediction_hash"], {}).get("z_reference") or {}
            sd = reference.get("sd_abs") or 1.0
            if r.get("z") is None:
                continue
            value = max(0.0, value + (abs(r["z"]) - reference.get("mean_abs", 0.8)) / sd - CUSUM_K)
            cusum.append(value)
            if value > CUSUM_THRESHOLD:
                alarms.append(len(cusum) - 1)
                value = 0.0
        alarm_at = alarms[-1] if alarms else None
        alarm_recent = alarm_at is not None and alarm_at >= len(cusum) - CUSUM_RECENT

        realized_by_hash = {r["prediction_hash"]: r for r in one_day}
        entries = []
        for p in sorted(predictions, key=lambda r: r["origin_date"])[-ENTRY_LIMIT:]:
            h1 = next(h for h in p["horizons"] if h["horizon"] == 1)
            realized = realized_by_hash.get(p["hash"])
            entries.append(
                {
                    "timestamp": p.get("timestamp"),
                    "ticker": p["ticker"],
                    "mode": p["mode"],
                    "origin_date": p["origin_date"],
                    "target_date": realized["target_date"] if realized else h1["target_date"],
                    "median": p["origin_close"],
                    "lower": _price(p["origin_close"], h1["log_band90"][0]),
                    "upper": _price(p["origin_close"], h1["log_band90"][1]),
                    "nominal": 0.9,
                    "realized": _price(p["origin_close"], realized["realized_log_return"]) if realized else None,
                    "hash": p["hash"],
                    "prev_hash": p["prev_hash"],
                }
            )

        latest_psi = max(predictions, key=lambda r: r["origin_date"]).get("psi")
        return {
            "chain": {"valid": chain["valid"], "records": chain["n"], "broken_at": chain["broken_at"], "reason": chain["reason"]},
            "coverage": coverage([r for r in one_day if r.get("mode") == "live"]),
            "coverage_retro": coverage([r for r in one_day if r.get("mode") != "live"]),
            "drift": {
                "psi": latest_psi,
                "cusum": cusum,
                "alarm_at": alarm_at,
                "alarm_count": len(alarms),
                "alarm_recent": alarm_recent,
                "threshold": CUSUM_THRESHOLD,
            },
            "entries": entries,
        }
