"""Őrszem: a webalkalmazás csak egyetlen helyen, lustán érheti el a `quantimate` csomagot.

* Modulszinten SEHOL nem importálható (így az API folyamata soha nem tölti be).
* Függvényen belüli import csak az `app/infrastructure/quantimate/` adaptereiben
  engedett — ezeket kizárólag a napi feladat (CLI) hívja.
"""

import ast
from pathlib import Path

APP_DIR = Path(__file__).resolve().parents[2] / "app"
ADAPTER_DIR = APP_DIR / "infrastructure" / "quantimate"


def _quantimate_names(node) -> list[str]:
    if isinstance(node, ast.Import):
        names = [alias.name for alias in node.names]
    elif isinstance(node, ast.ImportFrom) and node.module:
        names = [node.module]
    elif isinstance(node, ast.Call) and getattr(node.func, "attr", "") == "import_module":
        names = [arg.value for arg in node.args if isinstance(arg, ast.Constant)]
    else:
        return []
    return [name for name in names if name == "quantimate" or str(name).startswith("quantimate.")]


def test_quantimate_is_only_imported_lazily_inside_adapters():
    offenders = []
    for path in APP_DIR.rglob("*.py"):
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        top_level = {id(node) for node in tree.body}
        for node in ast.walk(tree):
            if not _quantimate_names(node):
                continue
            in_adapter = ADAPTER_DIR in path.parents
            if id(node) in top_level or not in_adapter:
                offenders.append(f"{path.relative_to(APP_DIR)}:{node.lineno}")
    assert offenders == []


def test_api_application_does_not_import_the_adapter():
    """A webes alkalmazás (main + presentation) nem hivatkozik a quantimate-adapterre."""
    for path in [APP_DIR / "main.py", *(APP_DIR / "presentation").rglob("*.py")]:
        source = path.read_text(encoding="utf-8")
        assert "infrastructure.quantimate" not in source, path
