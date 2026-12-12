"""A QuantiMate Windows-kiadásának teljes előállítása egy paranccsal.

    python packaging/build_release.py                 # minden lépés
    python packaging/build_release.py --skip-installer

Lépések: felület fordítása → THIRD_PARTY_NOTICES → ikon és verzióadatok → PyInstaller
→ licencfájlok a program mellé → Inno Setup telepítő (ha az ISCC elérhető).
Kimenet: packaging/dist/QuantiMate/ (a program) és packaging/output/ (a telepítő).
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

VERSION = "1.0.0"
ROOT = Path(__file__).resolve().parents[1]
PACKAGING = ROOT / "packaging"
BUILD = PACKAGING / "build"
DIST = PACKAGING / "dist"
OUTPUT = PACKAGING / "output"
ISCC_CANDIDATES = [
    Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Inno Setup 6" / "ISCC.exe",
    Path(os.environ.get("ProgramFiles(x86)", "")) / "Inno Setup 6" / "ISCC.exe",
    Path(os.environ.get("ProgramFiles", "")) / "Inno Setup 6" / "ISCC.exe",
]


def step(title: str) -> None:
    print(f"\n== {title}", flush=True)


def run(command: list[str], cwd: Path = ROOT) -> None:
    subprocess.run(command, cwd=cwd, check=True, shell=command[0].endswith(".cmd"))


def build_frontend() -> None:
    step("Felület fordítása (vite build)")
    run(["npm.cmd", "run", "build"], cwd=ROOT / "frontend")


def build_notices() -> None:
    step("THIRD_PARTY_NOTICES")
    run([sys.executable, str(PACKAGING / "third_party_notices.py"), str(BUILD / "THIRD_PARTY_NOTICES.txt")])


def build_icon() -> None:
    """A fejléc márkajele (izzó csillag sötét háttéren) több méretben, .ico formátumban."""
    step("Ikon")
    from PIL import Image, ImageDraw, ImageFilter

    size = 256
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(image).rounded_rectangle((0, 0, size - 1, size - 1), radius=56, fill=(4, 6, 12, 255))
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse((40, 40, 216, 216), fill=(255, 140, 66, 150))
    image.alpha_composite(glow.filter(ImageFilter.GaussianBlur(26)))
    core = ImageDraw.Draw(image)
    for radius, color in ((54, (255, 140, 66)), (40, (255, 217, 160)), (22, (255, 255, 255))):
        core.ellipse((128 - radius, 128 - radius, 128 + radius, 128 + radius), fill=color + (255,))
    image = image.filter(ImageFilter.SMOOTH_MORE)
    image.save(BUILD / "QuantiMate.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])


def build_version_info() -> None:
    step("Windows-verzióadatok")
    numbers = tuple(int(part) for part in VERSION.split(".")) + (0,)
    (BUILD / "version_info.txt").write_text(
        f"""VSVersionInfo(
  ffi=FixedFileInfo(filevers={numbers}, prodvers={numbers}, mask=0x3f, flags=0x0, OS=0x40004, fileType=0x1, subtype=0x0, date=(0, 0)),
  kids=[
    StringFileInfo([StringTable('040E04B0', [
      StringStruct('CompanyName', 'Csizmadia Máté'),
      StringStruct('FileDescription', 'QuantiMate — napi kockázati és sáv-előrejelzés'),
      StringStruct('FileVersion', '{VERSION}'),
      StringStruct('InternalName', 'QuantiMate'),
      StringStruct('LegalCopyright', '© 2026 Csizmadia Máté. Ingyenes személyes és oktatási használatra.'),
      StringStruct('OriginalFilename', 'QuantiMate.exe'),
      StringStruct('ProductName', 'QuantiMate'),
      StringStruct('ProductVersion', '{VERSION}')])]),
    VarFileInfo([VarStruct('Translation', [1038, 1200])])
  ]
)
""",
        encoding="utf-8",
    )


def build_program() -> Path:
    step("PyInstaller (ez több percig tart)")
    run([
        sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean",
        "--distpath", str(DIST), "--workpath", str(BUILD / "pyinstaller"), str(PACKAGING / "QuantiMate.spec"),
    ])
    program = DIST / "QuantiMate"
    shutil.copyfile(ROOT / "LICENSE", program / "LICENSE.txt")
    shutil.copyfile(BUILD / "THIRD_PARTY_NOTICES.txt", program / "THIRD_PARTY_NOTICES.txt")
    shutil.copyfile(ROOT / "CHANGELOG.md", program / "CHANGELOG.md")
    return program


def build_installer() -> Path | None:
    step("Telepítő (Inno Setup)")
    iscc = next((path for path in ISCC_CANDIDATES if path.is_file()), None)
    if iscc is None:
        print("Az Inno Setup (ISCC.exe) nem található — a telepítő kimarad.")
        return None
    OUTPUT.mkdir(parents=True, exist_ok=True)
    run([str(iscc), f"/DAppVersion={VERSION}", str(PACKAGING / "QuantiMate.iss")])
    return OUTPUT / f"QuantiMate-Setup-{VERSION}.exe"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="QuantiMate Windows-kiadás előállítása")
    parser.add_argument("--skip-frontend", action="store_true")
    parser.add_argument("--skip-installer", action="store_true")
    args = parser.parse_args(argv)
    BUILD.mkdir(parents=True, exist_ok=True)
    if not args.skip_frontend:
        build_frontend()
    build_notices()
    build_icon()
    build_version_info()
    program = build_program()
    print(f"\nProgram: {program}")
    if not args.skip_installer:
        installer = build_installer()
        if installer:
            print(f"Telepítő: {installer}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
