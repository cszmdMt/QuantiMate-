from app.application.use_cases.read_daily_forecast import CUSUM_RECENT, DailyForecastQueries


class MemoryLedger:
    def __init__(self, records):
        self.records = records

    def read(self):
        return self.records

    def verify(self):
        return {"valid": True, "n": len(self.records), "broken_at": None, "reason": None}


def _ledger(z_values):
    prediction = {
        "type": "prediction", "ticker": "NVDA", "mode": "backfill", "origin_date": "2026-01-01", "origin_close": 100.0,
        "hash": "p", "prev_hash": "0", "psi": 0.05, "z_reference": {"mean_abs": 0.8, "sd_abs": 0.6},
        "horizons": [{"horizon": 1, "target_date": "2026-01-02", "log_band90": [-0.05, 0.05]}],
    }
    realizations = [
        {"type": "realization", "ticker": "NVDA", "prediction_hash": "p", "mode": "backfill", "origin_date": f"2026-01-{i:02d}",
         "horizon": 1, "target_date": "2026-01-02", "z": z, "inside90": abs(z) < 1.6, "realized_log_return": 0.0}
        for i, z in enumerate(z_values, start=1)
    ]
    return DailyForecastQueries(lambda _t: MemoryLedger([prediction, *realizations]), ["NVDA"])


def test_old_alarm_resets_and_is_not_recent():
    z = [4.0] * 3 + [0.8] * (CUSUM_RECENT + 5)  # korai nagy hibák, utána nyugalom
    drift = _ledger(z).ledger_status("NVDA")["drift"]
    assert drift["alarm_count"] >= 1
    assert drift["alarm_recent"] is False
    assert drift["cusum"][-1] < drift["threshold"]


def test_fresh_alarm_is_recent():
    z = [0.8] * 30 + [4.0] * 3
    drift = _ledger(z).ledger_status("NVDA")["drift"]
    assert drift["alarm_recent"] is True
