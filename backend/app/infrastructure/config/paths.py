"""Hol vannak a program fájljai és hol a felhasználó adatai.

* Fejlesztéskor (repóból futtatva) mindkettő a repó gyökere — a viselkedés változatlan.
* Telepített (PyInstaller-rel csomagolt) programban:
  - BUNDLE_ROOT: a program saját, csak olvasott fájljai (közzétett eredmények, mag, frontend);
  - USER_HOME:  a felhasználó írható adatai — %LOCALAPPDATA%/QuantiMate
    (napló, adatbázis, modellek, piaci cache, .env).
* A `QM_HOME` környezeti változó mindkét esetben felülírja a USER_HOME-ot.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[4]


def is_frozen() -> bool:
    """Csomagolt (telepített) programként fut-e (PyInstaller, Nuitka vagy egyedi .exe)."""
    return bool(
        getattr(sys, "frozen", False)
        or hasattr(sys, "_MEIPASS")
        or "__compiled__" in globals()
    )


def bundle_root() -> Path:
    if hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS)  # type: ignore[attr-defined]
    if is_frozen():
        exe_dir = Path(sys.executable).resolve().parent
        internal = exe_dir / "_internal"
        return internal if internal.is_dir() else exe_dir
    return REPO_ROOT


def user_home() -> Path:
    override = os.environ.get("QM_HOME")
    if override:
        return Path(override)
    if is_frozen():
        base = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
        return Path(base) / "QuantiMate"
    return REPO_ROOT


BUNDLE_ROOT = bundle_root()
USER_HOME = user_home()
ENV_FILE = USER_HOME / ".env"
