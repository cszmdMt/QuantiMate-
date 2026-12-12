from datetime import date, datetime, timezone

from app.domain.entities.daily_forecast import DailyBar
from app.infrastructure.quantimate.market_data_adapter import drop_unfinished
from app.infrastructure.workers.scheduler import task_xml

BARS = [DailyBar(date(2026, 12, d), 10, 11, 9, 10.5) for d in (9, 10, 11)]


def test_running_session_is_dropped():
    # 2026-12-11 15:00 New York (20:00 UTC) — a nap még nem zárult le.
    assert [b.day.day for b in drop_unfinished(BARS, datetime(2026, 12, 11, 20, tzinfo=timezone.utc))] == [9, 10]


def test_finished_session_is_kept():
    # 2026-12-11 16:30 New York (21:30 UTC)
    assert [b.day.day for b in drop_unfinished(BARS, datetime(2026, 12, 11, 21, 30, tzinfo=timezone.utc))] == [9, 10, 11]


def test_task_definition_catches_up_and_wakes(tmp_path):
    xml = task_xml(tmp_path / "python.exe", tmp_path, "23:00", user="GEP\\teszt")
    # saját felhasználó, korlátozott jog → rendszergazda nélkül regisztrálható
    assert xml.count("<UserId>GEP\\teszt</UserId>") == 2
    assert "<RunLevel>LeastPrivilege</RunLevel>" in xml
    assert "<StartWhenAvailable>true</StartWhenAvailable>" in xml
    assert "<WakeToRun>true</WakeToRun>" in xml
    assert "app.infrastructure.workers.daily_job" in xml
    assert "T23:00:00" in xml


def test_frozen_program_schedules_itself_with_daily_job_switch(monkeypatch, tmp_path):
    import sys

    from app.infrastructure.workers import scheduler

    exe = tmp_path / "QuantiMate" / "QuantiMate.exe"
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "_MEIPASS", str(tmp_path / "QuantiMate" / "_internal"), raising=False)
    monkeypatch.setattr(sys, "executable", str(exe))
    command, arguments, workdir = scheduler.job_command()
    assert (command, arguments, workdir) == (exe, "--daily-job", exe.parent)
    xml = task_xml(command, workdir, "23:00", user="GEP\teszt", arguments=arguments)
    assert "<Arguments>--daily-job</Arguments>" in xml and "QuantiMate.exe" in xml


def test_installed_program_uses_its_own_task_name(monkeypatch, tmp_path):
    import sys

    from app.infrastructure.workers import scheduler

    assert scheduler.task_name() == scheduler.TASK_NAME
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "_MEIPASS", str(tmp_path), raising=False)
    assert scheduler.task_name() == scheduler.INSTALLED_TASK_NAME != scheduler.TASK_NAME
