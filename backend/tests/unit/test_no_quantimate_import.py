"""Őrszem: a webalkalmazás egyetlen modulja sem importálhatja a `quantimate` csomagot."""

import ast
from pathlib import Path

APP_DIR = Path(__file__).resolve().parents[2] / "app"


def test_backend_never_imports_quantimate():
    offenders = []
    for path in APP_DIR.rglob("*.py"):
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        for node in ast.walk(tree):
            names = []
            if isinstance(node, ast.Import):
                names = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom) and node.module:
                names = [node.module]
            elif isinstance(node, ast.Call) and getattr(node.func, "attr", "") == "import_module":
                names = [arg.value for arg in node.args if isinstance(arg, ast.Constant)]
            if any(name == "quantimate" or name.startswith("quantimate.") for name in names):
                offenders.append(str(path.relative_to(APP_DIR)))
    assert offenders == []
