from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response, status
from pydantic import BaseModel, Field

from app.application.use_cases.manage_alerts import ManageAlerts
from app.domain.entities.alert import AlertRule
from app.presentation.api.v1.schemas.mappers import ErrorSchema
from app.presentation.di.fastapi_deps import get_alert_events, get_evaluate_alerts, get_manage_alerts

router = APIRouter(prefix="/alerts", tags=["alerts"])

Kind = Literal["regime_change", "earnings_soon", "drift_alarm", "band_breach", "volatility_above"]


class RuleIn(BaseModel):
    kind: Kind
    ticker: str = Field(default="NVDA", min_length=1, max_length=12)
    threshold: float | None = Field(default=None, gt=0)
    channel: Literal["in_app", "browser"] = "in_app"


class RuleToggle(BaseModel):
    enabled: bool


class RuleOut(BaseModel):
    id: int
    kind: str
    ticker: str
    threshold: float | None
    channel: str
    enabled: bool
    created_at: datetime


def _out(rule: AlertRule) -> RuleOut:
    return RuleOut(
        id=rule.rule_id,
        kind=rule.kind.value,
        ticker=rule.ticker,
        threshold=rule.threshold,
        channel=rule.channel.value,
        enabled=rule.enabled,
        created_at=rule.created_at,
    )


Alerts = Annotated[ManageAlerts, Depends(get_manage_alerts)]
ERRORS = {404: {"model": ErrorSchema}, 422: {"model": ErrorSchema}}


@router.get("/rules", response_model=list[RuleOut], summary="Értesítési szabályok")
def list_rules(alerts: Alerts) -> list[RuleOut]:
    return [_out(rule) for rule in alerts.list_rules()]


@router.post("/rules", response_model=RuleOut, status_code=status.HTTP_201_CREATED, responses=ERRORS)
def create_rule(payload: RuleIn, alerts: Alerts) -> RuleOut:
    return _out(alerts.create(payload.kind, payload.ticker, payload.threshold, payload.channel))


@router.patch("/rules/{rule_id}", response_model=RuleOut, responses=ERRORS, summary="Szabály be/ki")
def toggle_rule(rule_id: int, payload: RuleToggle, alerts: Alerts) -> RuleOut:
    return _out(alerts.set_enabled(rule_id, payload.enabled))


@router.delete("/rules/{rule_id}", status_code=status.HTTP_204_NO_CONTENT, responses=ERRORS)
def delete_rule(rule_id: int, alerts: Alerts) -> Response:
    alerts.delete(rule_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


class EvaluationOut(BaseModel):
    rule: RuleOut
    status: Literal["triggered", "quiet", "no_data", "disabled"]
    message: str
    as_of: str | None


class EventOut(BaseModel):
    id: int
    rule_id: int
    ticker: str
    kind: str
    message: str
    as_of: str
    created_at: str
    channel: str | None


@router.get("/evaluation", response_model=list[EvaluationOut], summary="Szabályok élő kiértékelése a napi naplóból")
def evaluate(evaluator=Depends(get_evaluate_alerts)) -> list[EvaluationOut]:
    return [
        EvaluationOut(rule=_out(r.rule), status=r.status, message=r.message, as_of=r.as_of)
        for r in evaluator.execute()
    ]


@router.get("/events", response_model=list[EventOut], summary="A napi futás által rögzített riasztások")
def events(limit: int = Query(default=20, ge=1, le=200), repo=Depends(get_alert_events)) -> list[EventOut]:
    return [EventOut(**row) for row in repo.recent(limit)]
