"""Composition Root: az egyetlen hely, ahol konkrét osztályok összekapcsolódnak."""

from __future__ import annotations

from dataclasses import dataclass

from app.application.use_cases.check_health import CheckHealth
from app.application.use_cases.compare_experiments import CompareExperiments
from app.application.use_cases.get_calibration import GetCalibration
from app.application.use_cases.get_model_selection import GetModelSelection
from app.application.use_cases.list_experiments import ListExperiments
from app.application.use_cases.manage_alerts import ManageAlerts
from app.application.use_cases.manage_journal import ManageJournal
from app.application.use_cases.read_daily_forecast import DailyForecastQueries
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
from app.infrastructure.persistence.database import SqliteDatabase
from app.infrastructure.persistence.file_experiment_repo import FileExperimentRepository
from app.infrastructure.persistence.jsonl_forecast_ledger import JsonlForecastLedger
from app.infrastructure.persistence.sql_alert_repo import SqlAlertRuleRepository
from app.infrastructure.persistence.sql_trade_repo import SqlTradeRepository

API_VERSION = "0.1.0"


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


def build_container(settings: Settings) -> Container:
    experiments = FileExperimentRepository(settings.results_dir)
    probes = [
        ApiProbe(),
        QuantimateCoreProbe(settings.quantimate_dir),
        PublishedResultsProbe(experiments),
        MarketDataCacheProbe(settings.data_dir),
        ConfiguredServiceProbe("gemini", "gemini sentiment", settings.gemini_api_key),
        ConfiguredServiceProbe("sec", "sec edgar", settings.sec_contact_email),
        StorageProbe(settings.storage_dir),
        ForecastLedgerProbe(settings.ledger_path / f"{settings.tickers[0].upper()}.jsonl"),
        SchedulerHeartbeatProbe(settings.storage_dir / "job_logs" / "daily_last_run.json"),
    ]
    database = SqliteDatabase(settings.database_path)
    return Container(
        settings=settings,
        database=database,
        manage_journal=ManageJournal(SqlTradeRepository(database)),
        manage_alerts=ManageAlerts(SqlAlertRuleRepository(database)),
        daily_queries=DailyForecastQueries(
            lambda ticker: JsonlForecastLedger(settings.ledger_path / f"{ticker}.jsonl"), settings.tickers
        ),
        experiment_repository=experiments,
        list_experiments=ListExperiments(experiments),
        compare_experiments=CompareExperiments(experiments),
        get_model_selection=GetModelSelection(experiments),
        get_calibration=GetCalibration(experiments),
        check_health=CheckHealth(probes, API_VERSION),
    )
