"""Hol vannak a program fájljai és hol a felhasználó adatai.

* Fejlesztéskor (repóból futtatva) mindkettő a repó gyökere — a viselkedés változatlan.
* Telepített (PyInstaller-rel csomagolt) programban:
  - BUNDLE_ROOT: a program saját, csak olvasott fájljai (közzétett eredmények, mag, frontend);
  - USER_HOME:  a felhasználó írható adatai — %LOCALAPPDATA%\QuantiMate
    (napló, adatbázis, modellek, piaci cache, .env).
* A `QM_HOME` környezeti változó mindkét esetben felülírja a USER_HOME-ot.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[4]


def is_frozen() -> bool:
    """Csomagolt (telepített) programként fut-e."""
    return bool(getattr(sys, "frozen", False)) and hasattr(sys, "_MEIPASS")


def bundle_root() -> Path:
    return Path(sys._MEIPASS) if is_frozen() else REPO_ROOT  # type: ignore[attr-defined]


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
