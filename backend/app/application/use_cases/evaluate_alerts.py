"""Use case: értesítési szabályok kiértékelése a napi napló valós jeleiből.

Egyetlen igazságforrás: a napi feladat és a webes felület is ezt használja.
Ahol a szükséges jel hiányzik, az eredmény `no_data` — a kiértékelés nem találgat.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.application.use_cases.read_daily_forecast import DailyForecastQueries
from app.domain.entities.alert import AlertKind, AlertRule
from app.domain.exceptions import NotFoundError


@dataclass(frozen=True, slots=True)
class MarketSignals:
    ticker: str
    as_of: str | None = None
    regime_state: str | None = None
    regime_label: str | None = None
    earnings_days: int | None = None
    earnings_date: str | None = None
    earnings_estimated: bool = False
    volatility: float | None = None
    volatility_source: str | None = None
    drift_alarm: bool | None = None
    band_breach: bool | None = None


@dataclass(frozen=True, slots=True)
class AlertResult:
    rule: AlertRule
    status: str        # 'triggered' | 'quiet' | 'no_data' | 'disabled'
    message: str
    as_of: str | None


def collect_signals(queries: DailyForecastQueries, ticker: str) -> MarketSignals:
    try:
        brief = queries.briefing(ticker)
        status = queries.ledger_status(ticker)
    except NotFoundError:
        return MarketSignals(ticker=ticker)
    regime = brief.get("regime") or {}
    event = next(iter(brief.get("events") or []), None)
    volatility = brief.get("volatility") or {}
    model = volatility.get("model") or {}
    realized = [e for e in status.get("entries", []) if e.get("realized") is not None]
    last = realized[-1] if realized else None
    # A LightGBM-σ-t csak akkor használjuk, ha a validáción jobb volt az EWMA-nál; különben az EWMA marad.
    validation = model.get("validation_qlike") or {}
    model_ok = bool(model.get("sigma")) and bool(validation.get("model")) and validation["model"] < (validation.get("ewma") or 0)
    return MarketSignals(
        ticker=ticker,
        as_of=brief.get("as_of"),
        regime_state=regime.get("state"),
        regime_label=regime.get("label"),
        earnings_days=event["days_until"] if event else None,
        earnings_date=event["date"] if event else None,
        earnings_estimated=bool(event and event.get("source") == "estimate"),
        volatility=model["sigma"] if model_ok else volatility.get("daily"),
        volatility_source="LightGBM" if model_ok else ("EWMA" if volatility.get("daily") else None),
        drift_alarm=bool((status.get("drift") or {}).get("alarm_recent")),
        band_breach=(not (last["lower"] <= last["realized"] <= last["upper"])) if last else None,
    )


def evaluate_rule(rule: AlertRule, s: MarketSignals) -> AlertResult:
    def result(status: str, message: str) -> AlertResult:
        return AlertResult(rule, status, message, s.as_of)

    if not rule.enabled:
        return result("disabled", "Kikapcsolva.")
    if rule.kind is AlertKind.REGIME_CHANGE:
        if s.regime_state is None:
            return result("no_data", "Nincs rezsim-adat (a napi kiegészítés még nem futott).")
        if s.regime_state == "turbulent":
            return result("triggered", "A piac turbulens szakaszba lépett — óvatosabb pozícióméret javasolt.")
        return result("quiet", f"A piac jelenleg nem turbulens ({s.regime_label}).")
    if rule.kind is AlertKind.EARNINGS_SOON:
        if s.earnings_days is None:
            return result("no_data", "Nincs ismert gyorsjelentés-dátum.")
        when = f"{s.earnings_date}{' (becslés)' if s.earnings_estimated else ''}"
        if s.earnings_days <= rule.threshold:
            return result("triggered", f"Kb. {s.earnings_days} nap múlva gyorsjelentés: {when} — nagyobb kilengés várható.")
        return result("quiet", f"A gyorsjelentés kb. {s.earnings_days} nap múlva: {when}.")
    if rule.kind is AlertKind.DRIFT_ALARM:
        if s.drift_alarm is None:
            return result("no_data", "Az élő napló még nem érhető el.")
        if s.drift_alarm:
            return result("triggered", "Friss drift-riasztás: a modell becslései most kevésbé megbízhatók.")
        return result("quiet", "Nincs friss drift-riasztás.")
    if rule.kind is AlertKind.BAND_BREACH:
        if s.band_breach is None:
            return result("no_data", "Még nincs visszamért előrejelzés az összevetéshez.")
        if s.band_breach:
            return result("triggered", "A legutóbbi záróár kilépett a 90 %-os sávból — szokatlan mozgás.")
        return result("quiet", "A legutóbbi záróár a sávon belül volt.")
    if rule.kind is AlertKind.VOLATILITY_ABOVE:
        if s.volatility is None:
            return result("no_data", "Nincs ingadozás-becslés.")
        text = f"A várható napi ingadozás {s.volatility * 100:.1f} % ({s.volatility_source})"
        if s.volatility > rule.threshold:
            return result("triggered", f"{text} — a küszöb ({rule.threshold * 100:.1f} %) fölött.")
        return result("quiet", f"{text}.")
    return result("no_data", "Ismeretlen szabálytípus.")


class EvaluateAlerts:
    def __init__(self, queries: DailyForecastQueries, rules) -> None:
        self._queries = queries
        self._rules = rules

    def execute(self) -> list[AlertResult]:
        cache: dict[str, MarketSignals] = {}
        results = []
        for rule in self._rules.list():
            if rule.ticker not in cache:
                try:
                    cache[rule.ticker] = collect_signals(self._queries, rule.ticker)
                except NotFoundError:
                    cache[rule.ticker] = MarketSignals(ticker=rule.ticker)
            results.append(evaluate_rule(rule, cache[rule.ticker]))
        return results
