from datetime import datetime, timezone

import pytest

from app.domain.entities.alert import AlertKind, AlertRule
from app.domain.exceptions import ValidationError

NOW = datetime(2026, 1, 1, tzinfo=timezone.utc)


def test_threshold_rules():
    assert AlertRule(AlertKind.EARNINGS_SOON, "NVDA", NOW, threshold=3).threshold == 3
    with pytest.raises(ValidationError):
        AlertRule(AlertKind.EARNINGS_SOON, "NVDA", NOW)
    with pytest.raises(ValidationError):
        AlertRule(AlertKind.VOLATILITY_ABOVE, "NVDA", NOW, threshold=3)  # 3 = 300 %, nem tört szám
    with pytest.raises(ValidationError):
        AlertRule(AlertKind.DRIFT_ALARM, "NVDA", NOW, threshold=1)


def test_toggle_keeps_identity():
    rule = AlertRule(AlertKind.DRIFT_ALARM, "NVDA", NOW, rule_id=7)
    assert rule.toggled(False).enabled is False
    assert rule.toggled(False).rule_id == 7
