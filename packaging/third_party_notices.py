"""THIRD_PARTY_NOTICES.txt előállítása a kiadáshoz.

A telepítő Python- és JavaScript-csomagokat is tartalmaz; ezek licencei (MIT, BSD,
Apache-2.0 stb.) előírják a licencszöveg mellékelését. A szkript a TÉNYLEGESEN
telepített csomagokból gyűjt — a függőségi fát a megadott gyökerekből bejárva:

* Python: a backend/requirements-daily.txt csomagjai és azok futásidejű függőségei;
* JavaScript: a frontend/package.json `dependencies` (fejlesztői nélkül) és azok függőségei;
* betűkészletek: a frontend/src/assets/fonts/<név>/ mappák (a betűfájl mellett a licencszöveg, pl. OFL.txt).

Használat (a repó gyökeréből, a projekt virtuális környezetével):
    python packaging/third_party_notices.py [kimenet]
"""

from __future__ import annotations

import json
import re
import sys
from importlib import metadata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LICENSE_FILE = re.compile(r"(^|/)(licen[cs]e|copying|notice|authors)[^/]*$", re.IGNORECASE)
SKIP_PYTHON = {"pip", "setuptools", "wheel", "quantimate"}  # nem kerülnek a csomagba / saját kód
# A requirements.txt notebook-futtató és teszt csomagjai nem kerülnek a kiadott programba
# (a PyInstaller-spec is kizárja őket), ezért gyökérként sem számítanak.
DEV_ONLY_ROOTS = {"ipykernel", "nbformat", "nbclient", "nbconvert", "papermill", "pytest"}


def _canonical(name: str) -> str:
    return re.sub(r"[-_.]+", "-", name).lower()


def requirement_names(path: Path) -> list[str]:
    names = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        if line.startswith("-r "):
            names += requirement_names((path.parent / line[3:].strip()).resolve())
        else:
            names.append(re.split(r"[=<>!~\[; ]", line, maxsplit=1)[0])
    return names


def _runtime_requires(dist: metadata.Distribution) -> list[str]:
    out = []
    for requirement in dist.requires or []:
        name, _, marker = requirement.partition(";")
        if "extra ==" in marker:
            continue  # opcionális extrák nem kerülnek be
        if marker.strip() and "platform_system" in marker and "Windows" not in marker and "!=" not in marker:
            continue
        out.append(re.split(r"[=<>!~\[ (]", name.strip(), maxsplit=1)[0])
    return out


def python_closure(roots: list[str]) -> list[metadata.Distribution]:
    seen: dict[str, metadata.Distribution] = {}
    stack = list(roots)
    while stack:
        name = _canonical(stack.pop())
        if name in seen or name in SKIP_PYTHON:
            continue
        try:
            dist = metadata.distribution(name)
        except metadata.PackageNotFoundError:
            continue  # pl. csak más platformon szükséges függőség
        seen[name] = dist
        stack.extend(_runtime_requires(dist))
    return sorted(seen.values(), key=lambda d: _canonical(d.metadata["Name"]))


def _python_license(dist: metadata.Distribution) -> str:
    meta = dist.metadata
    expression = meta.get("License-Expression")
    if expression:
        return expression
    classifiers = [c.split("::")[-1].strip() for c in meta.get_all("Classifier") or [] if c.startswith("License ::")]
    short = (meta.get("License") or "").strip()
    if short and len(short) < 80 and "\n" not in short:
        return short
    return ", ".join(classifiers) or "lásd a mellékelt licencszöveget"


def _python_texts(dist: metadata.Distribution) -> list[str]:
    texts = []
    for file in dist.files or []:
        if LICENSE_FILE.search(str(file)):
            try:
                texts.append(Path(dist.locate_file(file)).read_text(encoding="utf-8", errors="replace").strip())
            except OSError:
                continue
    return texts


def js_closure(frontend: Path) -> list[dict]:
    modules = frontend / "node_modules"
    roots = list(json.loads((frontend / "package.json").read_text(encoding="utf-8")).get("dependencies", {}))
    seen: dict[str, dict] = {}
    stack = roots
    while stack:
        name = stack.pop()
        if name in seen:
            continue
        manifest_path = modules / name / "package.json"
        if not manifest_path.exists():
            continue
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        texts = [
            p.read_text(encoding="utf-8", errors="replace").strip()
            for p in sorted((modules / name).iterdir())
            if p.is_file() and LICENSE_FILE.search(p.name)
        ]
        seen[name] = {"name": name, "version": manifest.get("version", "?"), "license": manifest.get("license", "?"), "texts": texts}
        stack.extend(manifest.get("dependencies", {}))
    return sorted(seen.values(), key=lambda item: item["name"])


def bundled_fonts(frontend: Path) -> list[dict]:
    """A frontendbe csomagolt betűkészletek és licencszövegeik (mappánként egy betűcsalád)."""
    root = frontend / "src" / "assets" / "fonts"
    fonts = []
    for folder in sorted(p for p in root.glob("*") if p.is_dir()):
        texts = [p.read_text(encoding="utf-8", errors="replace").strip() for p in sorted(folder.glob("*.txt"))]
        fonts.append({"name": folder.name, "texts": texts})
    return fonts


def render(python: list[metadata.Distribution], javascript: list[dict], fonts: list[dict] | None = None) -> str:
    rule = "=" * 78
    parts = [
        "QuantiMate — THIRD PARTY NOTICES",
        "",
        "The QuantiMate release bundles the following third-party components. Each",
        "component is licensed under its own terms, reproduced below. The QuantiMate",
        "license (LICENSE.txt) does not restrict any right granted by these licenses.",
        "",
        f"Python packages: {len(python)} · JavaScript packages: {len(javascript)} · Fonts: {len(fonts or [])}",
        "",
    ]
    for dist in python:
        parts += [rule, f"{dist.metadata['Name']} {dist.version} — {_python_license(dist)}", rule]
        parts += _python_texts(dist) or ["(A csomag nem mellékelt külön licencfájlt; a licenc a fenti azonosító szerint.)"]
        parts.append("")
    for package in javascript:
        parts += [rule, f"{package['name']} {package['version']} (npm) — {package['license']}", rule]
        parts += package["texts"] or ["(A csomag nem mellékelt külön licencfájlt; a licenc a fenti azonosító szerint.)"]
        parts.append("")
    for font in fonts or []:
        parts += [rule, f"{font['name']} (font)", rule]
        parts += font["texts"] or ["(A betűkészlet mellé nem került licencszöveg.)"]
        parts.append("")
    return "\n".join(parts) + "\n"


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    output = Path(args[0]) if args else ROOT / "packaging" / "build" / "THIRD_PARTY_NOTICES.txt"
    roots = [n for n in requirement_names(ROOT / "backend" / "requirements-daily.txt") if _canonical(n) not in DEV_ONLY_ROOTS]
    python = python_closure(roots)
    javascript = js_closure(ROOT / "frontend")
    fonts = bundled_fonts(ROOT / "frontend")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(render(python, javascript, fonts), encoding="utf-8")
    print(f"{output}: {len(python)} Python- és {len(javascript)} JavaScript-csomag.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
