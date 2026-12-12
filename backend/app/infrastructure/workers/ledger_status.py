"""A napi előrejelzési napló állapota a parancssorban (csak olvas, quantimate nélkül).

Használat a `backend/` mappából:
    ..\\.venv\\Scripts\\python -m app.infrastructure.workers.ledger_status [--ticker NVDA]
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from app.application.use_cases.read_daily_forecast import DailyForecastQueries
from app.domain.exceptions import DomainError
from app.infrastructure.config.settings import get_settings
from app.infrastructure.persistence.jsonl_forecast_ledger import JsonlForecastLedger


def render(queries: DailyForecastQueries, ticker: str) -> str:
    status = queries.ledger_status(ticker)
    brief = queries.briefing(ticker)
    chain = status["chain"]
    lines = [
        f"{ticker} · utolsó előrejelzés: {brief['as_of']} ({brief['mode']}) · utolsó záró: {brief['last_close']:.2f} USD",
        f"Lánc: {'ÉP' if chain['valid'] else 'SÉRÜLT a ' + str(chain['broken_at']) + '. sornál'} · {chain['records']} bejegyzés",
    ]
    vol = brief["volatility"]
    ratio = f" ({vol['vs_typical']:.2f}× a tipikus)" if vol.get("vs_typical") else ""
    lines.append(f"Napi ingadozás: {vol['daily'] * 100:.2f} %{ratio}")
    for h in brief["horizons"]:
        lines.append(
            f"  +{h['horizon']:>2} nap · 90 %: {h['lower_90']:.2f} – {h['upper_90']:.2f} · 50 %: {h['lower_50']:.2f} – {h['upper_50']:.2f}"
        )
    for label, key in (("élő", "coverage"), ("visszamenőleges", "coverage_retro")):
        cov = status.get(key)
        if cov:
            lines.append(
                f"Lefedettség ({label}): {cov['coverage'] * 100:.1f} % (n={cov['realized']}, 95 % CI {cov['ci'][0] * 100:.1f}–{cov['ci'][1] * 100:.1f} %)"
            )
        else:
            lines.append(f"Lefedettség ({label}): még nincs adat")
    drift = status["drift"]
    psi = f"{drift['psi']:.3f}" if drift.get("psi") is not None else "—"
    alarm = "FRISS RIASZTÁS" if drift.get("alarm_recent") else f"nincs friss riasztás (korábban {drift.get('alarm_count', 0)}×)"
    lines.append(f"Drift: PSI {psi} · CUSUM: {alarm}")

    # 1. szint (ha a legfrissebb előrejelzés kiegészítést kapott)
    regime = brief.get("regime")
    if regime:
        lines.append(f"Rezsim (HMM): {regime['label']} ({regime['probability'] * 100:.0f} %) — statisztikai csoport, nem irányjóslat")
    for event in brief.get("events") or []:
        kind = "becslés" if event.get("source") == "estimate" else "kiírt"
        lines.append(f"Gyorsjelentés: {event['date']} ({kind}, {event['days_until']} nap múlva)")
    model = vol.get("model")
    if model:
        validation = model.get("validation_qlike") or {}
        extra = ""
        if validation.get("model") and validation.get("ewma"):
            extra = f" · validációs QLIKE: {validation['model']:.3f} vs EWMA {validation['ewma']:.3f}"
        lines.append(f"LightGBM-σ holnapra: {model['sigma'] * 100:.2f} % (tanítva: {model['trained_until']}){extra}")
    evaluation = status.get("volatility_evaluation") or {}
    if evaluation.get("n"):
        lines.append(
            f"Élő QLIKE: LightGBM {evaluation['qlike_model']:.3f} vs EWMA {evaluation['qlike_ewma']:.3f} (n={evaluation['n']})"
        )
    return "\n".join(lines)


def heartbeat_line(path: Path, ticker: str) -> str:
    """Az adott ticker utolsó napi futása az életjel-fájlból (ha van tickerenkénti bejegyzés)."""
    try:
        entry = json.loads(path.read_text(encoding="utf-8")).get("tickers", {}).get(ticker)
    except (OSError, ValueError, AttributeError):
        entry = None
    if not entry:
        return "Utolsó napi futás: nincs tickerenkénti életjel (a következő esti futás írja)"
    state = "sikeres" if entry.get("ok") else "HIBÁS"
    return f"Utolsó napi futás: {entry.get('finished_at')} UTC ({state})"


def main(argv: list[str] | None = None) -> int:
    settings = get_settings()
    parser = argparse.ArgumentParser(description="A napi előrejelzési napló állapota.")
    parser.add_argument("--ticker", default=settings.tickers[0])
    args = parser.parse_args(argv)
    def model_meta(ticker: str) -> dict | None:
        path = settings.storage_dir / "models" / f"{ticker}_vol_lgbm.json"
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None

    queries = DailyForecastQueries(
        lambda t: JsonlForecastLedger(settings.ledger_path / f"{t}.jsonl"), settings.tickers, model_meta_for=model_meta
    )
    try:
        print(render(queries, args.ticker.upper()))
        print(heartbeat_line(settings.storage_dir / "job_logs" / "daily_last_run.json", args.ticker.upper()))
    except DomainError as error:
        print(error.message)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
