"""A csomagolt QuantiMate füstpróbája — tiszta gépet közelítő környezetben.

* üres, ideiglenes felhasználói adatkönyvtár (QM_HOME), a kezdeti varázsló kihagyásával;
* a PATH-ból kivett Python/Node (csak a Windows rendszermappái maradnak);
* ellenőrzi: a felület és az API válaszol, a /api/v1/tickers működik, a `--daily-job`
  próbafutása (dry-run, internet kell) hiba nélkül lefut, és a csomagba került mag
  bájtra azonos a repóbeli quantimate/ mappával.

    python packaging/smoke_test.py [packaging/dist/QuantiMate]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _clean_env(home: Path) -> dict[str, str]:
    system = os.environ.get("SystemRoot", r"C:\Windows")
    env = {key: value for key, value in os.environ.items() if not key.upper().startswith(("PYTHON", "VIRTUAL_ENV", "QM_"))}
    env["PATH"] = os.pathsep.join([str(Path(system) / "System32"), system])
    env["QM_HOME"] = str(home)
    return env


def _get(url: str, headers: dict[str, str] | None = None) -> tuple[int, str]:
    req = urllib.request.Request(url, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=10) as response:
            return response.status, response.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as err:
        return err.code, err.read().decode("utf-8", errors="replace")


def _digest(folder: Path) -> str:
    hasher = hashlib.sha256()
    for path in sorted(folder.rglob("*.py")):
        hasher.update(path.relative_to(folder).as_posix().encode())
        hasher.update(path.read_bytes())
    return hasher.hexdigest()


def _check_hardened_bundle(program: Path) -> list[str]:
    """Negatív biztonsági ellenőrzés: 0 saját .py/.c/.pyx/.map és 0 nyers frontend .js."""
    internal = program / "_internal"
    problems: list[str] = []
    if not (internal / "frontend.pak").is_file():
        problems.append("hiányzik a titkosított _internal/frontend.pak")
    if not (internal / "quantimate" / "core_meta.json").is_file():
        problems.append("hiányzik a _internal/quantimate/core_meta.json")
    if not any((internal / "quantimate").rglob("*.pyd")):
        problems.append("nem találhatók lefordított .pyd modulok a _internal/quantimate alatt")

    leaks: list[str] = []
    for path in sorted(internal.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(internal).as_posix()
        if path.suffix in {".c", ".pyx", ".map"}:
            leaks.append(rel)
        elif path.suffix == ".js" and "frontend" in rel.lower():
            leaks.append(rel)
        elif path.suffix == ".py" and path.stat().st_size > 0 and (rel.startswith("app/") or rel.startswith("quantimate/")):
            leaks.append(rel)
    if leaks:
        problems.append("forrásszivárgás a csomagban: " + ", ".join(leaks[:10]))
    return problems


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="QuantiMate csomagolt program füstpróbája")
    parser.add_argument("program", nargs="?", default=str(ROOT / "packaging" / "dist" / "QuantiMate"))
    parser.add_argument("--hardened", action="store_true", help="negatív biztonsági füstpróba keményített buildhez")
    parsed = parser.parse_args(argv)

    program = Path(parsed.program)
    exe = program / "QuantiMate.exe"
    hardened = parsed.hardened or (program / "_internal" / "frontend.pak").is_file()
    failures: list[str] = []

    if hardened:
        leak_errors = _check_hardened_bundle(program)
        if leak_errors:
            failures.extend(leak_errors)
        else:
            print("OK  negatív biztonsági audit: 0 saját .py/.c/.pyx/.map és 0 nyers frontend .js")
    else:
        bundled_core = program / "_internal" / "quantimate"
        if _digest(bundled_core) != _digest(ROOT / "quantimate"):
            failures.append("a csomagba került quantimate/ eltér a repóbelitől")
        else:
            print("OK  a mag bájtra azonos a repóbelivel")

    with tempfile.TemporaryDirectory(prefix="qm_smoke_") as temp:
        home = Path(temp)
        (home / "setup_done.json").write_text("{}", encoding="utf-8")  # a varázsló kihagyása
        env = _clean_env(home)
        token = secrets.token_urlsafe(24)
        if hardened:
            env["QM_SESSION_TOKEN"] = token
        with socket.socket() as probe:
            busy = probe.connect_ex(("127.0.0.1", 8765)) == 0
        if busy:
            failures.append("a 8765-ös port foglalt — állítsd le a futó QuantiMate-et")
        server = subprocess.Popen([str(exe), "--no-browser"], env=env, cwd=program,
                                  stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        try:
            base = "http://127.0.0.1:8765"
            for _ in range(120):
                try:
                    status, _ = _get(f"{base}/api/v1/health")
                    if status == 200:
                        break
                except OSError:
                    time.sleep(1)
            else:
                failures.append("a szerver 120 s alatt sem indult el")
            if not failures or failures[-1] != "a szerver 120 s alatt sem indult el":
                status, page = _get(f"{base}/briefing")
                ok = status == 200 and "<div id=\"root\">" in page
                print(("OK  " if ok else "HIBA") + " a felület kiszolgálása (/briefing)")
                if not ok:
                    failures.append("a felület nem érkezett meg")

                if hardened:
                    for blocked in ("/docs", "/redoc", "/openapi.json"):
                        b_status, _ = _get(f"{base}{blocked}")
                        if b_status != 404:
                            failures.append(f"{blocked} nem 404-et adott ({b_status})")
                    unauth_status, _ = _get(f"{base}/api/v1/tickers")
                    if unauth_status != 401:
                        failures.append(f"token nélküli /api/v1/tickers nem 401-et adott ({unauth_status})")
                    else:
                        print("OK  /docs=404, /openapi.json=404 és token nélküli API=401")
                    auth_headers = {"X-QM-Token": token}
                else:
                    auth_headers = {}

                status, body = _get(f"{base}/api/v1/tickers", headers=auth_headers)
                if status != 200:
                    failures.append(f"/api/v1/tickers sikertelen ({status})")
                else:
                    tickers = [item["ticker"] for item in json.loads(body)]
                    print(f"OK  /api/v1/tickers: {tickers}")
                status, body = _get(f"{base}/api/v1/health")
                states = {c["name"]: c["state"] for c in json.loads(body)["components"]}
                print(f"OK  health: {states}")
        finally:
            server.terminate()
            server.wait(timeout=30)

        job = subprocess.run([str(exe), "--daily-job", "--ticker", "NVDA", "--dry-run"], env=env, cwd=program,
                             capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=900)
        summary = [line for line in (job.stdout + job.stderr).splitlines() if "NVDA:" in line]
        if job.returncode == 0 and summary:
            print(f"OK  napi feladat (dry-run): {summary[-1].split('INFO ', 1)[-1]}")
        else:
            failures.append(f"a napi feladat próbafutása sikertelen (kód {job.returncode}): {(job.stdout + job.stderr)[-800:]}")

    for failure in failures:
        print(f"HIBA {failure}")
    print("A füstpróba sikeres." if not failures else f"{len(failures)} hiba.")
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
