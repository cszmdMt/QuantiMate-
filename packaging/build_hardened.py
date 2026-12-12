"""Keményített Windows-kiadás előállítása (Cython .pyd + AES-256-GCM VFS + PyInstaller).

    python packaging/build_hardened.py
    python packaging/build_hardened.py --skip-installer --skip-smoke

Az eredeti `quantimate/` és `backend/app/` forrásfák érintetlenek maradnak: minden
Cython-fordítás az elkülönített `packaging/build/staging/` munkakönyvtárban történik.
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import os
import re
import secrets
import shutil
import subprocess
import sys
import zlib
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

PACKAGING = Path(__file__).resolve().parent
ROOT = PACKAGING.parent
BUILD = PACKAGING / "build"
STAGING = BUILD / "staging"
DIST = PACKAGING / "dist"
OUTPUT = PACKAGING / "output"

PAK_AAD = b"QuantiMate-VFS-v1"
VERSION_PATTERN = re.compile(r"""^__version__\s*=\s*["']([^"']+)["']""", re.MULTILINE)


def step(title: str) -> None:
    print(f"\n== {title}", flush=True)


def run(command: list[str], cwd: Path = ROOT, env: dict[str, str] | None = None) -> None:
    subprocess.run(command, cwd=cwd, env=env, check=True, shell=command[0].endswith(".cmd"))


def read_core_version() -> str:
    text = (ROOT / "quantimate" / "__init__.py").read_text(encoding="utf-8")
    match = VERSION_PATTERN.search(text)
    return match.group(1) if match else "0.0.0"


def build_obfuscated_frontend() -> Path:
    step("Keményített felület fordítása (QM_HARDEN_BUILD=1 vite build)")
    env = {**os.environ, "QM_HARDEN_BUILD": "1", "NODE_ENV": "production"}
    run(["npm.cmd", "run", "build"], cwd=ROOT / "frontend", env=env)
    dist_dir = ROOT / "frontend" / "dist"
    for source_map in dist_dir.rglob("*.map"):
        source_map.unlink()
    return dist_dir


def pack_encrypted_frontend(frontend_dist: Path, pak_out: Path) -> tuple[bytes, bytes]:
    """Összes statikus frontend-fájl -> zlib tömörítés -> AES-256-GCM `frontend.pak`."""
    step("Titkosított frontend VFS csomagolása (AES-256-GCM)")
    vfs: dict[str, dict[str, str]] = {}
    for file in sorted(frontend_dist.rglob("*")):
        if not file.is_file():
            continue
        rel = "/" + file.relative_to(frontend_dist).as_posix()
        mime, _ = mimetypes.guess_type(file.name)
        if file.suffix == ".js":
            mime = "application/javascript; charset=utf-8"
        elif file.suffix == ".css":
            mime = "text/css; charset=utf-8"
        elif file.suffix == ".html":
            mime = "text/html; charset=utf-8"
        vfs[rel] = {
            "mime": mime or "application/octet-stream",
            "hex": file.read_bytes().hex(),
        }
    compressed = zlib.compress(json.dumps(vfs, separators=(",", ":")).encode("utf-8"), level=9)

    real_key = secrets.token_bytes(32)
    mask_key = secrets.token_bytes(32)
    xored_key = bytes(a ^ b for a, b in zip(real_key, mask_key))
    nonce = secrets.token_bytes(12)

    ciphertext = AESGCM(real_key).encrypt(nonce, compressed, PAK_AAD)
    pak_out.parent.mkdir(parents=True, exist_ok=True)
    pak_out.write_bytes(nonce + ciphertext)
    print(f"  {pak_out.name}: {len(vfs)} fájl, {pak_out.stat().st_size // 1024} KB", flush=True)
    return xored_key, mask_key


def write_cython_vault(app_staging: Path, xored_key: bytes, mask_key: bytes) -> None:
    """XOR-maszkolt kulcsdarabok generálása a Cython által natív .pyd-vé fordítandó modulba."""
    xk = ", ".join(str(b) for b in xored_key)
    mk = ", ".join(str(b) for b in mask_key)
    (app_staging / "_vault.py").write_text(
        f"_XK = ({xk},)\n"
        f"_MK = ({mk},)\n"
        "def vfs_key() -> bytes:\n"
        "    return bytes(a ^ b for a, b in zip(_XK, _MK))\n",
        encoding="utf-8",
    )


def stage_and_compile_cython(skip_frontend: bool = False) -> Path:
    step("Staging előkészítése (az eredeti források érintetlenek maradnak)")
    if STAGING.exists():
        shutil.rmtree(STAGING)
    STAGING.mkdir(parents=True)

    shutil.copytree(
        ROOT / "quantimate",
        STAGING / "quantimate",
        ignore=shutil.ignore_patterns("__pycache__", "*.pyc", "*.pyo"),
    )
    shutil.copytree(
        ROOT / "backend" / "app",
        STAGING / "app",
        ignore=shutil.ignore_patterns("__pycache__", "*.pyc", "*.pyo"),
    )
    (STAGING / "quantimate" / "core_meta.json").write_text(
        json.dumps({"version": read_core_version()}, ensure_ascii=False),
        encoding="utf-8",
    )

    frontend_dist = ROOT / "frontend" / "dist" if skip_frontend else build_obfuscated_frontend()
    pak_path = BUILD / "frontend.pak"
    xored_key, mask_key = pack_encrypted_frontend(frontend_dist, pak_path)
    write_cython_vault(STAGING / "app", xored_key, mask_key)

    step("Cython 3 + MSVC fordítás natív .pyd binárisokra")
    setup_code = """
from pathlib import Path
from setuptools import Extension, setup
from Cython.Build import cythonize

root = Path(__file__).resolve().parent
exts = []
for py in sorted(root.rglob("*.py")):
    if py.name == "_compile_setup.py":
        continue
    if py.name == "__init__.py" and py.stat().st_size == 0:
        continue  # 0 bájtos csomagjelölők maradnak
    rel = py.relative_to(root).with_suffix("")
    mod_name = ".".join(rel.parts)
    exts.append(Extension(
        name=mod_name,
        sources=[str(py.relative_to(root))],
        extra_compile_args=["/O2", "/GS", "/Gy"],
    ))

setup(
    name="qm_native",
    ext_modules=cythonize(
        exts,
        nthreads=4,
        compiler_directives={
            "language_level": "3",
            "annotation_typing": False,   # KÖTELEZŐ FastAPI + Pydantic v2 kompatibilitáshoz
            "binding": True,              # KÖTELEZŐ inspect.signature() és Depends() működéséhez
            "emit_code_comments": False,  # Forrássorok ne kerüljenek köztes C kommentbe
            "embedsignature": False,      # Ne írjon szignatúrát a docstringbe
            "docstrings": False,          # Belső docstringek eltávolítása a binárisból
        },
    ),
)
"""
    setup_file = STAGING / "_compile_setup.py"
    setup_file.write_text(setup_code, encoding="utf-8")
    run([sys.executable, "_compile_setup.py", "build_ext", "--inplace"], cwd=STAGING)

    step("Köztes .py / .c / .pdb fájlok eltávolítása a staging mappából")
    shutil.rmtree(STAGING / "build", ignore_errors=True)
    setup_file.unlink(missing_ok=True)
    for artifact in list(STAGING.rglob("*")):
        if not artifact.is_file():
            continue
        if artifact.suffix in {".c", ".pyc", ".pyo", ".exp", ".lib", ".pdb"}:
            artifact.unlink()
        elif artifact.suffix == ".py" and not (artifact.name == "__init__.py" and artifact.stat().st_size == 0):
            artifact.unlink()

    launcher = STAGING / "launch_quantimate.py"
    launcher.write_text(
        "from app.desktop import main\n"
        "raise SystemExit(main())\n",
        encoding="utf-8",
    )
    return launcher


def verify_no_source_leaks(program_dir: Path) -> None:
    step("Negatív forrásszivárgás-ellenőrzés a dist mappán")
    internal = program_dir / "_internal"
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
        raise RuntimeError("BIZTONSÁGI HIBA: Nyers forrásfájl maradt a csomagban: " + ", ".join(leaks[:10]))
    print("  OK: 0 saját .py/.c/.pyx/.map és 0 nyers frontend .js található a csomagban.")


def build_hardened_program() -> Path:
    sys.path.insert(0, str(PACKAGING))
    import build_release

    build_release.build_notices()
    build_release.build_icon()
    build_release.build_version_info()

    step("Karcsúsított PyInstaller (--onedir, upx=False)")
    run([
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--distpath",
        str(DIST),
        "--workpath",
        str(BUILD / "pyinstaller_hardened"),
        str(PACKAGING / "QuantiMate.hardened.spec"),
    ])
    program = DIST / "QuantiMate"
    shutil.copyfile(ROOT / "LICENSE", program / "LICENSE.txt")
    shutil.copyfile(BUILD / "THIRD_PARTY_NOTICES.txt", program / "THIRD_PARTY_NOTICES.txt")
    shutil.copyfile(ROOT / "CHANGELOG.md", program / "CHANGELOG.md")
    verify_no_source_leaks(program)
    return program


def print_signing_instructions(program: Path, installer: Path | None) -> None:
    step("Kódaláírás előkészítve (Authenticode — a saját tanúsítványoddal futtasd)")
    print(f'  signtool.exe sign /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 "{program / "QuantiMate.exe"}"')
    if installer:
        print(f'  signtool.exe sign /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 "{installer}"')


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="QuantiMate keményített Windows-kiadás előállítása")
    parser.add_argument("--skip-frontend", action="store_true")
    parser.add_argument("--skip-installer", action="store_true")
    parser.add_argument("--skip-smoke", action="store_true")
    args = parser.parse_args(argv)

    BUILD.mkdir(parents=True, exist_ok=True)
    stage_and_compile_cython(skip_frontend=args.skip_frontend)
    program = build_hardened_program()

    if not args.skip_smoke:
        step("Negatív biztonsági füstpróba (smoke_test.py --hardened)")
        run([sys.executable, str(PACKAGING / "smoke_test.py"), "--hardened", str(program)])

    installer = None
    if not args.skip_installer:
        sys.path.insert(0, str(PACKAGING))
        import build_release

        installer = build_release.build_installer()

    print_signing_instructions(program, installer)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
