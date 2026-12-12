"""A napi előrejelzési napló állapota a parancssorban (csak olvas, quantimate nélkül).

Használat a `backend/` mappából:
    ..\\.venv\\Scripts\\python -m app.infrastructure.workers.ledger_status [--ticker NVDA]
"""

from __future__ import annotations

import argparse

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
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    settings = get_settings()
    parser = argparse.ArgumentParser(description="A napi előrejelzési napló állapota.")
    parser.add_argument("--ticker", default=settings.tickers[0])
    args = parser.parse_args(argv)
    queries = DailyForecastQueries(lambda t: JsonlForecastLedger(settings.ledger_path / f"{t}.jsonl"), settings.tickers)
    try:
        print(render(queries, args.ticker.upper()))
    except DomainError as error:
        print(error.message)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
