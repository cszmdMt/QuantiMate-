"""Use case: értesítési szabályok kezelése."""

from __future__ import annotations

from datetime import datetime, timezone

from app.domain.entities.alert import AlertChannel, AlertKind, AlertRule
from app.domain.exceptions import ValidationError
from app.domain.ports.repositories import IAlertRuleRepository

MAX_RULES = 50


class ManageAlerts:
    def __init__(self, repository: IAlertRuleRepository) -> None:
        self._repository = repository

    def list_rules(self) -> list[AlertRule]:
        return self._repository.list()

    def create(self, kind: str, ticker: str, threshold: float | None, channel: str) -> AlertRule:
        try:
            parsed_kind = AlertKind(kind)
            parsed_channel = AlertChannel(channel)
        except ValueError as error:
            raise ValidationError("Ismeretlen szabálytípus vagy csatorna.") from error
        existing = self._repository.list()
        if len(existing) >= MAX_RULES:
            raise ValidationError(f"Legfeljebb {MAX_RULES} szabály lehet.")
        ticker = ticker.strip().upper()
        if any(r.kind is parsed_kind and r.ticker == ticker and r.threshold == threshold for r in existing):
            raise ValidationError("Ilyen szabály már létezik.")
        rule = AlertRule(
            kind=parsed_kind,
            ticker=ticker,
            threshold=threshold,
            channel=parsed_channel,
            created_at=datetime.now(timezone.utc),
        )
        return self._repository.add(rule)

    def set_enabled(self, rule_id: int, enabled: bool) -> AlertRule:
        return self._repository.update(self._repository.get(rule_id).toggled(enabled))

    def delete(self, rule_id: int) -> None:
        self._repository.delete(rule_id)
