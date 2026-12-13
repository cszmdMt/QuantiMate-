"""Napi előrejelző feladat (parancssor) — a Feladatütemező ezt hívja.

Használat a `backend/` mappából:
    ..\\.venv\\Scripts\\python -m app.infrastructure.workers.daily_job            # napi futás
    ..\\.venv\\Scripts\\python -m app.infrastructure.workers.daily_job --backfill-days 250
    ..\\.venv\\Scripts\\python -m app.infrastructure.workers.daily_job --dry-run  # semmit nem ír
    ..\\.venv\\Scripts\\python -m app.infrastructure.workers.daily_job --no-news  # Hírkörnyezet nélkül

Minden futás önjavító: a kimaradt napokat pótolja, a lezárt célnapokat
visszaméri. Egyszerre csak egy példány futhat (zárolófájl). Az előrejelzések és a
riasztások után a Hírkörnyezet-lépés fut (`storage/news/`); ennek hibája a napi
előrejelzést és az életjel `ok` mezőjét nem érinti.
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
from datetime import date, datetime, time as day_time, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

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


NEW_YORK = ZoneInfo("America/New_York")
MARKET_CLOSE = day_time(16, 0)


def last_completed_session(now: datetime) -> date:
    """Az utolsó LEZÁRT NYSE-kereskedési nap (tartalék, ha a naplóban még nincs előrejelzés)."""
    from app.domain.value_objects.trading_calendar import is_trading_day

    local = now.astimezone(NEW_YORK)
    day = local.date() if local.time() >= MARKET_CLOSE else local.date() - timedelta(days=1)
    while not is_trading_day(day):
        day -= timedelta(days=1)
    return day


def news_as_of(settings, ticker: str, now: datetime) -> date:
    """Az értékelés napja: a ticker legfrissebb napi előrejelzésének origója (vagy a naptárból)."""
    records = JsonlForecastLedger(settings.ledger_path / f"{ticker.upper()}.jsonl").read()
    origins = [r["origin_date"] for r in records if r.get("type") == "prediction" and r.get("origin_date")]
    return date.fromisoformat(max(origins)) if origins else last_completed_session(now)


def build_news_use_case(settings):
    """A Hírkörnyezet-lépés összeállítása (a napi feladat saját composition rootja)."""
    from app.application.use_cases.assess_news_context import AssessNewsContext
    from app.infrastructure.news.gemini_assessor import GeminiNewsAssessor
    from app.infrastructure.news.jsonl_news_store import JsonlNewsContextStore
    from app.infrastructure.news.ledger_events import ForecastLedgerEvents
    from app.infrastructure.news.sec_filings import SecFilingsProvider
    from app.infrastructure.news.yahoo_news import YahooNewsProvider

    return AssessNewsContext(
        JsonlNewsContextStore(settings.news_path),
        GeminiNewsAssessor(settings.gemini_api_key, settings.news_model),
        news=YahooNewsProvider(),
        filings=SecFilingsProvider(settings.sec_contact_email, settings.news_path / "cache"),
        events=ForecastLedgerEvents(lambda t: JsonlForecastLedger(settings.ledger_path / f"{t}.jsonl")),
    )


def record_news_context(settings, tickers: list[str], build=None, now: datetime | None = None) -> dict:
    """Hírkörnyezet tickerenként, az előrejelzések és a riasztások UTÁN.

    Soha nem dob kivételt: a hiba csak naplóba és az életjel `news` mezőjébe kerül,
    a napi előrejelzés és az életjel `ok` mezője ettől nem változik.
    """
    build = build or build_news_use_case
    now = now or datetime.now(timezone.utc)
    results: dict[str, str] = {}
    try:
        use_case = build(settings)
    except Exception as error:  # noqa: BLE001 — a hírlépés sosem állíthatja meg a futást
        logger.error("Hírkörnyezet: a lépés nem indítható: %s", type(error).__name__)
        return {"ok": False, "results": {t.upper(): f"HIBA: {type(error).__name__}" for t in tickers}}
    for ticker in tickers:
        symbol = ticker.upper()
        try:
            assessment = use_case.execute(symbol, news_as_of(settings, symbol, now))
        except Exception as error:  # noqa: BLE001
            logger.error("Hírkörnyezet (%s): nem sikerült: %s", symbol, type(error).__name__)
            results[symbol] = f"HIBA: {type(error).__name__}"
            continue
        if assessment is None:
            results[symbol] = "már értékelve"
        else:
            results[symbol] = assessment.status.value
            logger.info("Hírkörnyezet (%s, %s): %s", symbol, assessment.as_of, assessment.status.value)
    ok = all(not text.startswith("HIBA") for text in results.values())
    return {"ok": ok, "results": results}


def run_news_step(settings, tickers: list[str]) -> dict:
    """A hírlépés saját zárral (két párhuzamos futás ne értékeljen kétszer); sosem dob."""
    try:
        with single_instance(settings.storage_dir / "job_logs" / "news.lock"):
            return record_news_context(settings, tickers)
    except SystemExit:
        logger.warning("Hírkörnyezet: egy másik futás már dolgozik rajta — kihagyva.")
        return {"ok": True, "results": {}, "skipped": "locked"}
    except Exception as error:  # noqa: BLE001
        logger.error("Hírkörnyezet: a lépés nem futott le: %s", type(error).__name__)
        return {"ok": False, "results": {}}


def write_heartbeat(
    path: Path, ok: bool, results: dict[str, str], failed: set[str] | None = None, news: dict | None = None
) -> None:
    """Életjel a health végpontnak: tickerenként, mikor futott utoljára és sikeres volt-e.

    A korábbi tickerek bejegyzései megmaradnak: egy kézi, egytickeres futás nem írja felül
    a többi ticker esti eredményét. A `news` (opcionális) a Hírkörnyezet-lépés eredménye;
    a meglévő mezők jelentését nem befolyásolja.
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
    if news is not None:
        payload["news"] = news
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
    parser.add_argument("--no-news", action="store_true", help="a Hírkörnyezet-lépés (hírek, SEC, Gemini) kihagyása")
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
        news = None if args.no_news else run_news_step(settings, tickers)
        write_heartbeat(
            settings.storage_dir / "job_logs" / HEARTBEAT_FILE, ok=exit_code == 0, results=results, failed=failed,
            news=news,
        )
    logger.info("Kész (%s).", datetime.now(timezone.utc).isoformat(timespec="seconds"))
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
