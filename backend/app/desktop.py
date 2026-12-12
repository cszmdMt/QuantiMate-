"""A telepített QuantiMate indítóprogramja (a `QuantiMate.exe` belépési pontja).

    QuantiMate.exe                 helyi szerver + böngésző (első indításkor rövid beállítás)
    QuantiMate.exe --daily-job     a napi előrejelző feladat (ezt hívja a Feladatütemező)
    QuantiMate.exe --setup         a kezdeti beállítás újbóli futtatása
    QuantiMate.exe --no-browser    szerver böngésző megnyitása nélkül

Fejlesztéskor is futtatható a `backend/` mappából:  python -m app.desktop
"""

from __future__ import annotations

import argparse
import importlib
import json
import os
import secrets
import socket
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

DEFAULT_PORT = 8765
SETUP_MARKER = "setup_done.json"


# -- tiszta segédfüggvények (tesztelhetők) --------------------------------------------


def read_env(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if line and not line.startswith("#") and "=" in line:
            key, _, value = line.partition("=")
            values[key.strip()] = value.strip()
    return values


def write_env_value(path: Path, key: str, value: str) -> None:
    """Egy kulcsot beír vagy frissít a .env-ben; a többi sort érintetlenül hagyja."""
    path.parent.mkdir(parents=True, exist_ok=True)
    lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    replaced = False
    for index, raw in enumerate(lines):
        if raw.split("=", 1)[0].strip() == key:
            lines[index] = f"{key}={value}"
            replaced = True
    if not replaced:
        lines.append(f"{key}={value}")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def looks_like_email(value: str) -> bool:
    local, at, domain = value.partition("@")
    return bool(local) and bool(at) and "." in domain and " " not in value


def find_free_port(preferred: int = DEFAULT_PORT, attempts: int = 20) -> int:
    for port in range(preferred, preferred + attempts):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            try:
                probe.bind(("127.0.0.1", port))
            except OSError:
                continue
            return port
    raise RuntimeError("Nem található szabad helyi port a QuantiMate számára.")


def running_instance(port: int = DEFAULT_PORT) -> bool:
    """Fut-e már QuantiMate ezen a porton (akkor csak a böngészőt nyitjuk meg)."""
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/v1/health", timeout=1.5) as response:
            body = json.loads(response.read().decode("utf-8"))
            return response.status == 200 and isinstance(body, dict) and "components" in body
    except (OSError, ValueError):
        return False


def setup_done(home: Path) -> bool:
    return (home / SETUP_MARKER).exists()


def mark_setup_done(home: Path, choices: dict) -> None:
    home.mkdir(parents=True, exist_ok=True)
    (home / SETUP_MARKER).write_text(json.dumps(choices, ensure_ascii=False, indent=2), encoding="utf-8")


def ask_yes_no(question: str, default: bool = True, reader=input) -> bool:
    suffix = "[I/n]" if default else "[i/N]"
    answer = reader(f"{question} {suffix} ").strip().lower()
    if not answer:
        return default
    return answer in {"i", "igen", "y", "yes"}


# -- környezet és futtatás ---------------------------------------------------------------


def use_utf8_output() -> None:
    """Ékezethelyes kimenet: a csomagolt program átirányításkor a rendszer ANSI-kódlapját használná."""
    for stream in (sys.stdout, sys.stderr):
        if stream is not None and hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")


def prepare_environment() -> None:
    """A csomagolt program környezete: felület helye, csendes TensorFlow, felhasználói könyvtárak."""
    from app.infrastructure.config.paths import BUNDLE_ROOT, USER_HOME

    os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
    os.environ.setdefault("QM_DATA_DIR", str(USER_HOME / "data"))
    pak = BUNDLE_ROOT / "frontend.pak"
    if pak.is_file():
        os.environ.setdefault("QM_FRONTEND_PAK", str(pak))
    else:
        frontend = BUNDLE_ROOT / "frontend_dist"
        if (frontend / "index.html").exists():
            os.environ.setdefault("QM_FRONTEND_DIR", str(frontend))
    for sub in ("data", "storage/ledger", "storage/db", "storage/models", "storage/job_logs"):
        (USER_HOME / sub).mkdir(parents=True, exist_ok=True)


def first_run_setup(reader=input) -> None:
    from app.infrastructure.config.paths import ENV_FILE, USER_HOME

    print("=" * 70)
    print(" QuantiMate — kezdeti beállítás")
    print("=" * 70)
    print("A program ingyenesen használható személyes és oktatási célra (LICENSE.txt).")
    print("Nem befektetési tanácsadás: kockázatot és ártartományt becsül, irányt nem.")
    print(f"Az adataid helye: {USER_HOME}")
    print()
    print("A gyorsjelentés-becsléshez a SEC (amerikai tőzsdefelügyelet) kapcsolati")
    print("e-mail-címet kér a lekérdezésekhez. Ez csak a te gépeden tárolódik.")
    email = reader("SEC kapcsolati e-mail (Enter = kihagyás): ").strip()
    if email and looks_like_email(email):
        write_env_value(ENV_FILE, "SEC_CONTACT_EMAIL", email)
    elif email:
        print("  Ez nem tűnik e-mail-címnek — kihagyva (később a --setup kapcsolóval megadható).")

    schedule = ask_yes_no("Fusson a napi előrejelzés minden este 23:00-kor (Feladatütemező)?", True, reader)
    backfill = ask_yes_no("Feltöltsem most visszamenőleg a naplót (250 nap, néhány perc, internet kell)?", True, reader)

    if schedule:
        from app.infrastructure.workers.scheduler import register_task

        print("A napi feladat regisztrálása…")
        register_task()
    if backfill:
        print("Visszamenőleges feltöltés — ez tickerenként pár percig tart…")
        run_daily_job(["--backfill-days", "250"])
    mark_setup_done(USER_HOME, {"schedule": schedule, "backfill": backfill, "sec_email": bool(email)})
    print("Kész. A felület a böngésződben nyílik meg.")
    print()


def run_daily_job(args: list[str]) -> int:
    from app.infrastructure.workers.daily_job import main as daily_main

    try:
        return daily_main(args)
    except SystemExit as stop:  # pl. már fut egy másik napi futás
        return stop.code if isinstance(stop.code, int) else 1


def _wait_for_server(port: int, timeout: float = 15.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if running_instance(port):
            return True
        time.sleep(0.1)
    return False


def _serve_with_webview(app, port: int, auth_url: str) -> bool:
    """Zárt Edge WebView2 ablak indítása (`debug=False`); False, ha a pywebview nincs telepítve."""
    try:
        webview = importlib.import_module("webview")
    except ImportError:
        return False
    import uvicorn

    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    try:
        if not _wait_for_server(port):
            return False
        webview.create_window("QuantiMate", auth_url, width=1440, height=900, min_size=(1024, 680))
        webview.start(gui="edgechromium", debug=False, private_mode=False)
        return True
    finally:
        server.should_exit = True
        thread.join(timeout=5)


def serve(open_browser: bool = True) -> int:
    from app.infrastructure.config.paths import is_frozen

    if not is_frozen() and running_instance(DEFAULT_PORT):
        print(f"A QuantiMate már fut: http://127.0.0.1:{DEFAULT_PORT}")
        if open_browser:
            webbrowser.open(f"http://127.0.0.1:{DEFAULT_PORT}")
        return 0

    import uvicorn
    from app.main import create_app

    frozen = is_frozen()
    port = find_free_port(DEFAULT_PORT)
    token: str | None = None
    if frozen:
        token = os.environ.get("QM_SESSION_TOKEN") or secrets.token_urlsafe(32)
        os.environ["QM_SESSION_TOKEN"] = token

    app = create_app(session_token=token)
    base_url = f"http://127.0.0.1:{port}"
    launch_url = f"{base_url}/__auth?t={token}" if token else base_url

    if open_browser and frozen and _serve_with_webview(app, port, launch_url):
        return 0

    print(f"QuantiMate fut: {base_url}  (az ablak bezárásával a program leáll)")
    if open_browser:
        threading.Timer(1.5, webbrowser.open, args=(launch_url,)).start()
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="QuantiMate", description="QuantiMate — napi kockázati és sáv-előrejelzés")
    parser.add_argument("--daily-job", action="store_true", help="a napi előrejelző feladat futtatása")
    parser.add_argument("--setup", action="store_true", help="a kezdeti beállítás újbóli futtatása")
    parser.add_argument("--no-browser", action="store_true", help="ne nyissa meg a böngészőt")
    args, rest = parser.parse_known_args(sys.argv[1:] if argv is None else argv)

    use_utf8_output()
    prepare_environment()
    if args.daily_job:
        return run_daily_job(rest)

    from app.infrastructure.config.paths import USER_HOME

    if args.setup or not setup_done(USER_HOME):
        first_run_setup()
    return serve(open_browser=not args.no_browser)


if __name__ == "__main__":
    raise SystemExit(main())
