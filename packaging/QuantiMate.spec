# -*- mode: python ; coding: utf-8 -*-
# PyInstaller-specifikáció a QuantiMate telepített programjához (egy mappás, konzolos).
# Futtatás: python packaging/build_release.py  (ez előbb lefordítja a felületet és az ikont)

from pathlib import Path

from PyInstaller.utils.hooks import collect_data_files, collect_submodules

ROOT = Path(SPECPATH).resolve().parent
BUILD = ROOT / "packaging" / "build"

hiddenimports = (
    collect_submodules("app")
    + collect_submodules("uvicorn")  # a uvicorn futásidőben választ protokollt és eseményhurkot
    + collect_submodules("quantimate")  # a mag lusta alias-betöltővel importál
    + ["dotenv", "lightgbm", "hmmlearn", "hmmlearn.hmm", "sklearn", "pyarrow", "pandas", "numpy"]
)

datas = [
    (str(ROOT / "frontend" / "dist"), "frontend_dist"),
    (str(ROOT / "results"), "results"),
] + collect_data_files("lightgbm")

# A notebook-futtató, teszt- és GUI-csomagok nem kellenek a programhoz.
excludes = [
    "IPython", "ipykernel", "ipython_pygments_lexers", "jupyter_client", "jupyter_core", "nbclient",
    "nbconvert", "nbformat", "papermill", "pytest", "_pytest", "tkinter", "PyInstaller",
]

a = Analysis(
    [str(ROOT / "backend" / "app" / "desktop.py")],
    pathex=[str(ROOT / "backend"), str(ROOT)],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    excludes=excludes,
    noarchive=False,
    # A mag forrásként kerül a csomagba: a quantimate/ fájljai bájtra azonosak maradnak.
    module_collection_mode={"quantimate": "py"},
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="QuantiMate",
    console=True,  # a konzolablak mutatja a címet és az állapotot; bezárása leállítja a programot
    icon=str(BUILD / "QuantiMate.ico"),
    version=str(BUILD / "version_info.txt"),
    upx=False,
)
coll = COLLECT(exe, a.binaries, a.datas, strip=False, upx=False, name="QuantiMate")
