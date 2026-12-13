"""FastAPI `Depends()` függőségek: a use case-eket a konténerből adják."""

from fastapi import Request

from app.application.use_cases.check_health import CheckHealth
from app.application.use_cases.compare_experiments import CompareExperiments
from app.application.use_cases.get_calibration import GetCalibration
from app.application.use_cases.get_model_selection import GetModelSelection
from app.application.use_cases.list_experiments import ListExperiments
from app.application.use_cases.manage_alerts import ManageAlerts
from app.application.use_cases.manage_journal import ManageJournal
from app.application.use_cases.read_daily_forecast import DailyForecastQueries
from app.application.use_cases.read_news_context import NewsContextQueries
from app.presentation.di.container import Container


def get_container(request: Request) -> Container:
    return request.app.state.container


def get_check_health(request: Request) -> CheckHealth:
    return get_container(request).check_health


def get_list_experiments(request: Request) -> ListExperiments:
    return get_container(request).list_experiments


def get_compare_experiments(request: Request) -> CompareExperiments:
    return get_container(request).compare_experiments


def get_model_selection(request: Request) -> GetModelSelection:
    return get_container(request).get_model_selection


def get_calibration(request: Request) -> GetCalibration:
    return get_container(request).get_calibration


def get_manage_journal(request: Request) -> ManageJournal:
    return get_container(request).manage_journal


def get_manage_alerts(request: Request) -> ManageAlerts:
    return get_container(request).manage_alerts


def get_evaluate_alerts(request: Request):
    return get_container(request).evaluate_alerts


def get_alert_events(request: Request):
    return get_container(request).alert_events


def get_daily_queries(request: Request) -> DailyForecastQueries:
    return get_container(request).daily_queries


def get_news_queries(request: Request) -> NewsContextQueries:
    return get_container(request).news_queries
