"""Őrteszt: a backend minden külső importja telepíthető a függőségfájlokból.

* minden külső csomag szerepel a requirements-daily.txt (mag + web) láncában;
* a webes API rétegei (minden, ami nem a napi feladat vagy a mag-adapter) csak a
  requirements-web.txt csomagjaira támaszkodnak — így a „csak web” telepítés elég az API-hoz.
"""

from __future__ import annotations

import ast
import re
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2]
APP = BACKEND / "app"
LOCAL = {"app", "quantimate"}  # a repó saját csomagjai
IMPORT_TO_DIST = {"dotenv": "python-dotenv", "sklearn": "scikit-learn", "pydantic_settings": "pydantic-settings"}
WEB_TRANSITIVE = {"pydantic", "starlette"}  # a FastAPI hozza magával
HEAVY_LAYERS = ("infrastructure/quantimate/", "infrastructure/workers/")


def _requirements(path: Path) -> set[str]:
    names: set[str] = set()
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        if line.startswith("-r "):
            names |= _requirements((path.parent / line[3:].strip()).resolve())
            continue
        names.add(re.split(r"[=<>!~\[; ]", line, maxsplit=1)[0].lower().replace("_", "-"))
    return names


def _imports(source: Path) -> set[str]:
    found = set()
    for node in ast.walk(ast.parse(source.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            found |= {alias.name.split(".")[0] for alias in node.names}
        elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
            found.add(node.module.split(".")[0])
    return {name for name in found if name not in sys.stdlib_module_names and name not in LOCAL}


def _dist(name: str) -> str:
    return IMPORT_TO_DIST.get(name, name).lower().replace("_", "-")


def test_every_external_import_is_installable():
    available = _requirements(BACKEND / "requirements-daily.txt") | WEB_TRANSITIVE
    missing = {
        f"{path.relative_to(BACKEND)}: {name}"
        for path in APP.rglob("*.py")
        for name in _imports(path)
        if _dist(name) not in available
    }
    assert not missing, f"Hiányzó függőség: {sorted(missing)}"


def test_web_layers_need_only_the_web_requirements():
    web = _requirements(BACKEND / "requirements-web.txt") | WEB_TRANSITIVE
    heavy = {
        f"{path.relative_to(BACKEND)}: {name}"
        for path in APP.rglob("*.py")
        if not any(layer in path.relative_to(APP).as_posix() for layer in HEAVY_LAYERS)
        for name in _imports(path)
        if _dist(name) not in web
    }
    assert not heavy, f"A webes réteg nehéz függőséget importál: {sorted(heavy)}"
