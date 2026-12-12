"""A csomagolt QuantiMate füstpróbája — tiszta gépet közelítő környezetben.

* üres, ideiglenes felhasználói adatkönyvtár (QM_HOME), a kezdeti varázsló kihagyásával;
* a PATH-ból kivett Python/Node (csak a Windows rendszermappái maradnak);
* ellenőrzi: a felület és az API válaszol, a /api/v1/tickers működik, a `--daily-job`
  próbafutása (dry-run, internet kell) hiba nélkül lefut, és a csomagba került mag
  bájtra azonos a repóbeli quantimate/ mappával.

    python packaging/smoke_test.py [packaging/dist/QuantiMate]
"""

from __future__ import annotations

import hashlib
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _clean_env(home: Path) -> dict[str, str]:
    system = os.environ.get("SystemRoot", r"C:\Windows")
    env = {key: value for key, value in os.environ.items() if not key.upper().startswith(("PYTHON", "VIRTUAL_ENV", "QM_"))}
    env["PATH"] = os.pathsep.join([str(Path(system) / "System32"), system])
    env["QM_HOME"] = str(home)
    return env


def _get(url: str) -> tuple[int, str]:
    with urllib.request.urlopen(url, timeout=10) as response:
        return response.status, response.read().decode("utf-8", errors="replace")


def _digest(folder: Path) -> str:
    hasher = hashlib.sha256()
    for path in sorted(folder.rglob("*.py")):
        hasher.update(path.relative_to(folder).as_posix().encode())
        hasher.update(path.read_bytes())
    return hasher.hexdigest()


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    program = Path(args[0]) if args else ROOT / "packaging" / "dist" / "QuantiMate"
    exe = program / "QuantiMate.exe"
    failures: list[str] = []

    bundled_core = program / "_internal" / "quantimate"
    if _digest(bundled_core) != _digest(ROOT / "quantimate"):
        failures.append("a csomagba került quantimate/ eltér a repóbelitől")
    else:
        print("OK  a mag bájtra azonos a repóbelivel")

    with tempfile.TemporaryDirectory(prefix="qm_smoke_") as temp:
        home = Path(temp)
        (home / "setup_done.json").write_text("{}", encoding="utf-8")  # a varázsló kihagyása
        env = _clean_env(home)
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
                status, body = _get(f"{base}/api/v1/tickers")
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
