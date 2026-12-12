import json
from datetime import datetime, timedelta, timezone

from app.domain.ports.providers import ComponentState
from app.infrastructure.health_probes import SchedulerHeartbeatProbe
from app.infrastructure.workers.daily_job import write_heartbeat


def test_heartbeat_round_trip_is_live(tmp_path):
    path = tmp_path / "job_logs" / "daily_last_run.json"
    write_heartbeat(path, ok=True, results={"NVDA": "naprakész"})
    assert json.loads(path.read_text(encoding="utf-8"))["results"] == {"NVDA": "naprakész"}
    assert SchedulerHeartbeatProbe(path).check().state is ComponentState.LIVE


def test_missing_failed_and_stale_heartbeats(tmp_path):
    path = tmp_path / "beat.json"
    assert SchedulerHeartbeatProbe(path).check().state is ComponentState.OFFLINE

    write_heartbeat(path, ok=False, results={"NVDA": "HIBA"})
    assert SchedulerHeartbeatProbe(path).check().state is ComponentState.OFFLINE

    old = (datetime.now(timezone.utc) - timedelta(days=3)).isoformat(timespec="seconds")
    path.write_text(json.dumps({"finished_at": old, "ok": True, "results": {}}), encoding="utf-8")
    assert SchedulerHeartbeatProbe(path).check().state is ComponentState.ON_CALL


def test_single_ticker_run_keeps_the_other_tickers(tmp_path):
    path = tmp_path / "beat.json"
    write_heartbeat(path, ok=True, results={"NVDA": "ok", "AMD": "ok", "MSFT": "ok"})
    write_heartbeat(path, ok=False, results={"AMD": "HIBA: hálózat"}, failed={"AMD"})
    tickers = json.loads(path.read_text(encoding="utf-8"))["tickers"]
    assert set(tickers) == {"NVDA", "AMD", "MSFT"}
    assert tickers["AMD"]["ok"] is False and tickers["NVDA"]["ok"] is True
