"""Napi előrejelző feladat (parancssor) — a Feladatütemező ezt hívja.

Használat a `backend/` mappából:
    ..\\.venv\\Scripts\\python -m app.infrastructure.workers.daily_job            # napi futás
    ..\\.venv\\Scripts\\python -m app.infrastructure.workers.daily_job --backfill-days 250
    ..\\.venv\\Scripts\\python -m app.infrastructure.workers.daily_job --dry-run  # semmit nem ír

Minden futás önjavító: a kimaradt napokat pótolja, a lezárt célnapokat
visszaméri. Egyszerre csak egy példány futhat (zárolófájl).
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import shutil
import sys
import tempfile
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from app.application.services.daily_workflow import DailyWorkflow, Enrichers
from app.domain.exceptions import DomainError
from app.infrastructure.config.paths import ENV_FILE
from app.infrastructure.config.settings import get_settings
from app.infrastructure.persistence.jsonl_forecast_ledger import JsonlForecastLedger
from app.infrastructure.quantimate.earnings_adapter import EarningsCalendar
from app.infrastructure.quantimate.market_data_adapter import QuantimateDailyBars
from app.infrastructure.quantimate.regime_adapter import HmmRegimeEstimator
from app.infrastructure.quantimate.volatility_model_adapter import LightGbmVolatilityModel


def load_environment(env_file: Path) -> None:
    """A `.env` értékei környezeti változóként (a mag SEC-hívása onnan olvassa a kontaktot).

    A már beállított környezeti változókat nem írja felül.
    """
    if not env_file.exists():
        return
    from dotenv import load_dotenv

    load_dotenv(env_file, override=False)

LOCK_STALE_SECONDS = 2 * 60 * 60
HEARTBEAT_FILE = "daily_last_run.json"


def record_alerts(settings) -> list[dict]:
    """A beállított értesítési szabályokat kiértékeli és a kiváltottakat naplózza.

    Hiba esetén csak naplóz — a riasztás nem akaszthatja meg a napi előrejelzést.
    """
    from app.application.use_cases.evaluate_alerts import EvaluateAlerts
    from app.application.use_cases.read_daily_forecast import DailyForecastQueries
    from app.infrastructure.persistence.database import SqliteDatabase
    from app.infrastructure.persistence.sql_alert_event_repo import SqlAlertEventRepository
    from app.infrastructure.persistence.sql_alert_repo import SqlAlertRuleRepository

    try:
        database = SqliteDatabase(settings.database_path)
        queries = DailyForecastQueries(lambda t: JsonlForecastLedger(settings.ledger_path / f"{t}.jsonl"), settings.tickers)
        created = SqlAlertEventRepository(database).record_triggered(
            EvaluateAlerts(queries, SqlAlertRuleRepository(database)).execute()
        )
    except Exception as error:  # noqa: BLE001 — a riasztás sosem állíthatja meg a futást
        logger.error("A riasztások kiértékelése nem sikerült: %s", error)
        return []
    for event in created:
        logger.info("RIASZTÁS (%s): %s", event["kind"], event["message"])
    if not created:
        logger.info("Nincs új riasztás.")
    return created


def write_heartbeat(path: Path, ok: bool, results: dict[str, str], failed: set[str] | None = None) -> None:
    """Életjel a health végpontnak: tickerenként, mikor futott utoljára és sikeres volt-e.

    A korábbi tickerek bejegyzései megmaradnak: egy kézi, egytickeres futás nem írja felül
    a többi ticker esti eredményét.
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    failed = {t.upper() for t in (failed or set())}
    try:
        previous = json.loads(path.read_text(encoding="utf-8")).get("tickers", {})
    except (OSError, ValueError, AttributeError):
        previous = {}
    tickers = dict(previous)
    for ticker, summary in results.items():
        tickers[ticker.upper()] = {"finished_at": now, "ok": ticker.upper() not in failed, "summary": summary}
    payload = {"finished_at": now, "ok": ok, "results": results, "tickers": tickers}
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    temp.replace(path)


logger = logging.getLogger("quantimate.daily")


@contextmanager
def single_instance(lock_file: Path):
    lock_file.parent.mkdir(parents=True, exist_ok=True)
    if lock_file.exists() and time.time() - lock_file.stat().st_mtime > LOCK_STALE_SECONDS:
        lock_file.unlink()  # beragadt zár egy megszakadt futásból
    try:
        descriptor = os.open(lock_file, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    except FileExistsError:
        raise SystemExit("Egy másik napi futás már folyamatban van — kilépés.") from None
    try:
        os.write(descriptor, str(os.getpid()).encode())
        yield
    finally:
        os.close(descriptor)
        lock_file.unlink(missing_ok=True)


def configure_logging(log_dir: Path) -> None:
    log_dir.mkdir(parents=True, exist_ok=True)
    log_file = log_dir / f"daily_{datetime.now():%Y-%m}.log"
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
        handlers=[logging.FileHandler(log_file, encoding="utf-8"), logging.StreamHandler(sys.stdout)],
    )


def main(argv: list[str] | None = None) -> int:
    settings = get_settings()
    parser = argparse.ArgumentParser(description="QuantiMate napi (0. szintű) előrejelzés.")
    parser.add_argument("--ticker", action="append", help="ticker (többször is megadható); alapból a beállításokból")
    parser.add_argument("--backfill-days", type=int, default=0, help="üres naplónál ennyi napot tölt fel visszamenőleg")
    parser.add_argument("--dry-run", action="store_true", help="ideiglenes másolaton fut, a valódi naplót nem módosítja")
    parser.add_argument("--no-enrich", action="store_true", help="csak a 0. szint (rezsim, gyorsjelentés, LightGBM nélkül)")
    args = parser.parse_args(argv)

    configure_logging(settings.storage_dir / "job_logs")
    load_environment(ENV_FILE)
    provider = QuantimateDailyBars(settings.data_dir)
    enrichers = None
    if not args.no_enrich:
        enrichers = Enrichers(
            regime=HmmRegimeEstimator(),
            earnings=EarningsCalendar(settings.data_dir),
            volatility=LightGbmVolatilityModel(settings.storage_dir / "models"),
        )
    tickers = args.ticker or settings.tickers
    exit_code = 0

    results: dict[str, str] = {}
    failed: set[str] = set()
    with single_instance(settings.storage_dir / "job_logs" / "daily.lock"):
        for ticker in tickers:
            ledger_file = settings.ledger_path / f"{ticker.upper()}.jsonl"
            target = ledger_file
            scratch = None
            if args.dry_run:
                scratch = Path(tempfile.mkdtemp(prefix="qm_dry_"))
                target = scratch / ledger_file.name
                if ledger_file.exists():
                    shutil.copy2(ledger_file, target)
            try:
                workflow = DailyWorkflow(provider, JsonlForecastLedger(target), enrichers=enrichers)
                report = workflow.run(ticker.upper(), backfill_days=args.backfill_days)
                logger.info("%s%s", "[DRY-RUN] " if args.dry_run else "", report.summary())
                results[ticker.upper()] = report.summary()
            except (DomainError, ConnectionError, ValueError) as error:
                logger.error("%s: a napi futás nem sikerült: %s", ticker, error)
                results[ticker.upper()] = f"HIBA: {error}"
                failed.add(ticker.upper())
                exit_code = 1
            finally:
                if scratch:
                    shutil.rmtree(scratch, ignore_errors=True)
    if not args.dry_run:
        record_alerts(settings)
        write_heartbeat(
            settings.storage_dir / "job_logs" / HEARTBEAT_FILE, ok=exit_code == 0, results=results, failed=failed
        )
    logger.info("Kész (%s).", datetime.now(timezone.utc).isoformat(timespec="seconds"))
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
