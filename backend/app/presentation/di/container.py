"""Composition Root: az egyetlen hely, ahol konkrét osztályok összekapcsolódnak."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from app.application.use_cases.check_health import CheckHealth
from app.application.use_cases.evaluate_alerts import EvaluateAlerts
from app.application.use_cases.compare_experiments import CompareExperiments
from app.application.use_cases.get_calibration import GetCalibration
from app.application.use_cases.get_model_selection import GetModelSelection
from app.application.use_cases.list_experiments import ListExperiments
from app.application.use_cases.manage_alerts import ManageAlerts
from app.application.use_cases.manage_journal import ManageJournal
from app.application.use_cases.read_daily_forecast import DailyForecastQueries
from app.application.use_cases.read_news_context import NewsContextQueries
from app.domain.ports.repositories import IExperimentRepository
from app.infrastructure.config.settings import Settings
from app.infrastructure.health_probes import (
    ApiProbe,
    ForecastLedgerProbe,
    ConfiguredServiceProbe,
    MarketDataCacheProbe,
    PublishedResultsProbe,
    QuantimateCoreProbe,
    SchedulerHeartbeatProbe,
    StorageProbe,
)
from app.infrastructure.news.gemini_assessor import GeminiNewsAssessor
from app.infrastructure.news.jsonl_news_store import JsonlNewsContextStore
from app.infrastructure.news.news_probe import NewsContextProbe
from app.infrastructure.persistence.database import SqliteDatabase
from app.infrastructure.persistence.file_experiment_repo import FileExperimentRepository
from app.infrastructure.persistence.jsonl_forecast_ledger import JsonlForecastLedger
from app.infrastructure.persistence.sql_alert_event_repo import SqlAlertEventRepository
from app.infrastructure.persistence.sql_alert_repo import SqlAlertRuleRepository
from app.infrastructure.persistence.sql_trade_repo import SqlTradeRepository

API_VERSION = "1.1.0"


@dataclass(slots=True)
class Container:
    settings: Settings
    experiment_repository: IExperimentRepository
    list_experiments: ListExperiments
    compare_experiments: CompareExperiments
    get_model_selection: GetModelSelection
    get_calibration: GetCalibration
    check_health: CheckHealth
    database: SqliteDatabase
    manage_journal: ManageJournal
    manage_alerts: ManageAlerts
    daily_queries: DailyForecastQueries
    evaluate_alerts: EvaluateAlerts
    alert_events: SqlAlertEventRepository
    news_queries: NewsContextQueries


def _read_json(path: Path) -> dict | None:
    """Kis JSON-metaadat (pl. a volatilitás-modell validációja); hiány vagy hiba esetén None."""
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def build_container(settings: Settings) -> Container:
    experiments = FileExperimentRepository(settings.results_dir)
    news_store = JsonlNewsContextStore(settings.news_path)
    probes = [
        ApiProbe(),
        QuantimateCoreProbe(settings.quantimate_dir),
        PublishedResultsProbe(experiments),
        MarketDataCacheProbe(settings.data_dir),
        ConfiguredServiceProbe("gemini", "gemini sentiment", settings.gemini_api_key),
        ConfiguredServiceProbe("sec", "sec edgar", settings.sec_contact_email),
        StorageProbe(settings.storage_dir),
        ForecastLedgerProbe(settings.ledger_path, settings.tickers),
        SchedulerHeartbeatProbe(settings.storage_dir / "job_logs" / "daily_last_run.json", tickers=settings.tickers),
        NewsContextProbe(
            news_store, settings.tickers, GeminiNewsAssessor(settings.gemini_api_key, settings.news_model).configured
        ),
    ]
    database = SqliteDatabase(settings.database_path)
    alert_rules = SqlAlertRuleRepository(database)
    daily_queries = DailyForecastQueries(
        lambda ticker: JsonlForecastLedger(settings.ledger_path / f"{ticker}.jsonl"),
        settings.tickers,
        model_meta_for=lambda ticker: _read_json(settings.storage_dir / "models" / f"{ticker}_vol_lgbm.json"),
    )
    return Container(
        settings=settings,
        database=database,
        manage_journal=ManageJournal(SqlTradeRepository(database)),
        manage_alerts=ManageAlerts(alert_rules),
        daily_queries=daily_queries,
        evaluate_alerts=EvaluateAlerts(daily_queries, alert_rules),
        alert_events=SqlAlertEventRepository(database),
        news_queries=NewsContextQueries(news_store, settings.tickers),
        experiment_repository=experiments,
        list_experiments=ListExperiments(experiments),
        compare_experiments=CompareExperiments(experiments),
        get_model_selection=GetModelSelection(experiments),
        get_calibration=GetCalibration(experiments),
        check_health=CheckHealth(probes, API_VERSION),
    )
