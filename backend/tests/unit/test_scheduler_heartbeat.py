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


def test_probe_judges_every_configured_ticker(tmp_path):
    path = tmp_path / "beat.json"
    tickers = ["NVDA", "AMD", "MSFT"]
    write_heartbeat(path, ok=True, results={"NVDA": "ok", "AMD": "ok", "MSFT": "ok"})
    assert SchedulerHeartbeatProbe(path, tickers=tickers).check().state is ComponentState.LIVE

    write_heartbeat(path, ok=False, results={"AMD": "HIBA"}, failed={"AMD"})
    failed = SchedulerHeartbeatProbe(path, tickers=tickers).check()
    assert failed.state is ComponentState.OFFLINE and "AMD" in failed.detail

    write_heartbeat(path, ok=True, results={"AMD": "ok"})
    beat = json.loads(path.read_text(encoding="utf-8"))
    beat["tickers"]["MSFT"]["finished_at"] = (datetime.now(timezone.utc) - timedelta(days=3)).isoformat()
    path.write_text(json.dumps(beat), encoding="utf-8")
    stale = SchedulerHeartbeatProbe(path, tickers=tickers + ["TSLA"]).check()
    assert stale.state is ComponentState.ON_CALL
    assert "MSFT: last" in stale.detail and "TSLA: no run" in stale.detail


def test_status_cli_heartbeat_line(tmp_path):
    from app.infrastructure.workers.ledger_status import heartbeat_line

    path = tmp_path / "beat.json"
    assert "nincs tickerenkénti" in heartbeat_line(path, "NVDA")
    write_heartbeat(path, ok=False, results={"AMD": "HIBA"}, failed={"AMD"})
    assert "HIBÁS" in heartbeat_line(path, "AMD")
