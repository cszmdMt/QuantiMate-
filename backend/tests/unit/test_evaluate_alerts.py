from datetime import datetime, timezone

from app.application.use_cases.evaluate_alerts import MarketSignals, evaluate_rule
from app.domain.entities.alert import AlertKind, AlertRule

NOW = datetime(2026, 12, 12, tzinfo=timezone.utc)


def rule(kind, threshold=None, enabled=True):
    return AlertRule(kind, "NVDA", NOW, threshold=threshold, enabled=enabled, rule_id=1)


EMPTY = MarketSignals(ticker="NVDA")
SIGNALS = MarketSignals(
    ticker="NVDA", as_of="2026-12-11", regime_state="turbulent", regime_label="Turbulens",
    earnings_days=5, earnings_date="2026-12-16", earnings_estimated=True,
    volatility=0.045, volatility_source="LightGBM", drift_alarm=True, band_breach=False,
)


def test_missing_signals_never_trigger():
    for kind, threshold in [
        (AlertKind.REGIME_CHANGE, None), (AlertKind.EARNINGS_SOON, 7), (AlertKind.DRIFT_ALARM, None),
        (AlertKind.BAND_BREACH, None), (AlertKind.VOLATILITY_ABOVE, 0.03),
    ]:
        assert evaluate_rule(rule(kind, threshold), EMPTY).status == "no_data"


def test_real_signals_trigger_with_explanations():
    assert evaluate_rule(rule(AlertKind.REGIME_CHANGE), SIGNALS).status == "triggered"
    earnings = evaluate_rule(rule(AlertKind.EARNINGS_SOON, 7), SIGNALS)
    assert earnings.status == "triggered" and "(becslés)" in earnings.message
    assert evaluate_rule(rule(AlertKind.DRIFT_ALARM), SIGNALS).status == "triggered"
    assert evaluate_rule(rule(AlertKind.BAND_BREACH), SIGNALS).status == "quiet"
    vol = evaluate_rule(rule(AlertKind.VOLATILITY_ABOVE, 0.03), SIGNALS)
    assert vol.status == "triggered" and "LightGBM" in vol.message
    assert evaluate_rule(rule(AlertKind.VOLATILITY_ABOVE, 0.05), SIGNALS).status == "quiet"


def test_disabled_rule_is_reported_as_disabled():
    assert evaluate_rule(rule(AlertKind.DRIFT_ALARM, enabled=False), SIGNALS).status == "disabled"


class _Queries:
    def __init__(self, validation):
        self.validation = validation

    def briefing(self, ticker):
        return {
            "as_of": "2026-12-11", "regime": None, "events": [],
            "volatility": {"daily": 0.06, "model": {"sigma": 0.04, "validation_qlike": self.validation}},
        }

    def ledger_status(self, ticker):
        return {"entries": [], "drift": {"alarm_recent": False}}


def test_lightgbm_sigma_only_when_it_beat_ewma_on_validation():
    from app.application.use_cases.evaluate_alerts import collect_signals

    better = collect_signals(_Queries({"model": 0.48, "ewma": 0.53}), "MSFT")
    assert (better.volatility, better.volatility_source) == (0.04, "LightGBM")
    worse = collect_signals(_Queries({"model": 0.43, "ewma": 0.41}), "AMD")
    assert (worse.volatility, worse.volatility_source) == (0.06, "EWMA")
    unknown = collect_signals(_Queries(None), "AMD")
    assert unknown.volatility_source == "EWMA"
