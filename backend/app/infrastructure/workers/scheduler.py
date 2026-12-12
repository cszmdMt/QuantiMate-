"""A napi feladat Windows Feladatütemező-bejegyzésének elkészítése.

Alapból CSAK kiírja, mit regisztrálna (semmit nem módosít):
    ..\\.venv\\Scripts\\python -m app.infrastructure.workers.scheduler
Regisztráció / állapot / törlés (a felhasználó döntése):
    ..\\.venv\\Scripts\\python -m app.infrastructure.workers.scheduler --register
    ..\\.venv\\Scripts\\python -m app.infrastructure.workers.scheduler --status
    ..\\.venv\\Scripts\\python -m app.infrastructure.workers.scheduler --unregister

A feladat:
  * minden nap 23:00-kor fut (a New York-i zárás után magyar idő szerint —
    a nyári időszámítás eltolódása mellett is biztonságosan),
  * bejelentkezéskor is lefut, és ha a gép ki volt kapcsolva, pótol
    (StartWhenAvailable) — a munkafolyamat a kimaradt napokat magától feldolgozza,
  * fel is ébresztheti a gépet (WakeToRun),
  * akkuról is fut, és 30 percnél tovább nem futhat,
  * az aktuális felhasználó nevében, korlátozott jogosultsággal fut — ezért a
    regisztrálásához nem kell rendszergazdai jog.
"""

from __future__ import annotations

import argparse
import getpass
import os
import subprocess
import sys
from pathlib import Path
from xml.sax.saxutils import escape

TASK_NAME = "QuantiMate napi elorejelzes"
# A telepített program külön néven ütemez: így nem írja felül (és az eltávolító nem törli)
# ugyanazon a gépen a repóból futó fejlesztői napi feladatot. A telepítő .iss-e ezt a nevet törli.
INSTALLED_TASK_NAME = "QuantiMate napi elorejelzes (telepitett)"


def task_name() -> str:
    from app.infrastructure.config.paths import is_frozen

    return INSTALLED_TASK_NAME if is_frozen() else TASK_NAME
BACKEND_DIR = Path(__file__).resolve().parents[3]


def current_user() -> str:
    domain = os.environ.get("USERDOMAIN")
    user = getpass.getuser()
    return f"{domain}\\{user}" if domain else user


def task_xml(
    python: Path,
    workdir: Path,
    at: str = "23:00",
    user: str | None = None,
    arguments: str = "-m app.infrastructure.workers.daily_job",
) -> str:
    command = escape(str(python))
    arguments = escape(arguments)
    principal = escape(user or current_user())
    return f"""<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.4" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>QuantiMate: napi 0. szintű előrejelzés a j+1. napra, kimaradt napok pótlásával.</Description></RegistrationInfo>
  <Triggers>
    <CalendarTrigger>
      <StartBoundary>2026-01-01T{at}:00</StartBoundary>
      <ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay>
    </CalendarTrigger>
    <LogonTrigger><UserId>{principal}</UserId><Delay>PT5M</Delay></LogonTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">
      <UserId>{principal}</UserId>
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>LeastPrivilege</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <StartWhenAvailable>true</StartWhenAvailable>
    <WakeToRun>true</WakeToRun>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <RunOnlyIfNetworkAvailable>true</RunOnlyIfNetworkAvailable>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <ExecutionTimeLimit>PT30M</ExecutionTimeLimit>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>{command}</Command>
      <Arguments>{arguments}</Arguments>
      <WorkingDirectory>{escape(str(workdir))}</WorkingDirectory>
    </Exec>
  </Actions>
</Task>
"""


def job_command() -> tuple[Path, str, Path]:
    """Mit indítson a feladat: fejlesztéskor a Python-modult, telepítve magát a programot."""
    from app.infrastructure.config.paths import is_frozen

    executable = Path(sys.executable)
    if is_frozen():
        return executable, "--daily-job", executable.parent
    return executable, "-m app.infrastructure.workers.daily_job", BACKEND_DIR


def write_task_definition(at: str = "23:00") -> Path:
    """Elkészíti a feladat XML-leírását a felhasználói adatkönyvtárban, és visszaadja az útvonalát."""
    from app.infrastructure.config.settings import get_settings

    command, arguments, workdir = job_command()
    xml_path = get_settings().storage_dir / "job_logs" / "daily_task.xml"
    xml_path.parent.mkdir(parents=True, exist_ok=True)
    xml_path.write_text(task_xml(command, workdir, at, arguments=arguments), encoding="utf-16")
    return xml_path


def register_task(at: str = "23:00") -> int:
    """Regisztrálja (vagy frissíti) a napi feladatot az aktuális felhasználó nevében."""
    return _run(["schtasks", "/Create", "/TN", task_name(), "/XML", str(write_task_definition(at)), "/F"])


def _run(command: list[str]) -> int:
    # A Windows-konzol kimenete OEM kódlapú — így az ékezetes üzenetek olvashatók maradnak.
    completed = subprocess.run(command, capture_output=True, text=True, encoding="oem", errors="replace")
    print((completed.stdout or completed.stderr).strip())
    return completed.returncode


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="A napi előrejelzés ütemezése (Windows Feladatütemező).")
    parser.add_argument("--register", action="store_true", help="ténylegesen regisztrálja a feladatot")
    parser.add_argument("--status", action="store_true", help="kiírja a regisztrált feladat állapotát")
    parser.add_argument("--unregister", action="store_true", help="törli a regisztrált feladatot")
    parser.add_argument("--at", default="23:00", help="napi indítási idő (helyi idő, HH:MM)")
    args = parser.parse_args(argv)

    if args.status:
        return _run(["schtasks", "/Query", "/TN", task_name(), "/V", "/FO", "LIST"])
    if args.unregister:
        return _run(["schtasks", "/Delete", "/TN", task_name(), "/F"])

    xml_path = write_task_definition(args.at)
    command = ["schtasks", "/Create", "/TN", task_name(), "/XML", str(xml_path), "/F"]

    if not args.register:
        print("A feladat-leírás elkészült:", xml_path)
        print("Regisztráláshoz futtasd:", " ".join(f'"{part}"' if " " in part else part for part in command))
        return 0
    return _run(command)


if __name__ == "__main__":
    raise SystemExit(main())
