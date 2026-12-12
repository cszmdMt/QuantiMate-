# -*- mode: python ; coding: utf-8 -*-
# Keményített PyInstaller-specifikáció a QuantiMate asztali kiadásához.
# Futtatás: python packaging/build_hardened.py
# A saját Python-kód (.pyd natív binárisok) a packaging/build/staging mappából érkezik,
# a frontend pedig egyetlen AES-256-GCM titkosított `frontend.pak` archívumként.

from pathlib import Path

from PyInstaller.utils.hooks import collect_data_files, collect_submodules

ROOT = Path(SPECPATH).resolve().parent
BUILD = ROOT / "packaging" / "build"
STAGING = BUILD / "staging"

compiled_binaries = [
    (str(pyd), str(pyd.parent.relative_to(STAGING)))
    for pyd in sorted(STAGING.rglob("*.pyd"))
]

empty_pkg_markers = [
    (str(init_py), str(init_py.parent.relative_to(STAGING)))
    for init_py in sorted(STAGING.rglob("__init__.py"))
    if init_py.stat().st_size == 0
]

hiddenimports = (
    collect_submodules("uvicorn")
    + collect_submodules("fastapi")
    + collect_submodules("pydantic")
    + collect_submodules("pydantic_settings")
    + [
        "starlette.middleware.trustedhost",
        "sqlite3",
        "zoneinfo",
        "tzdata",
        "dotenv",
        "httpx",
        "requests",
        "numpy",
        "pandas",
        "pyarrow",
        "scipy.special",
        "scipy.stats",
        "sklearn",
        "hmmlearn",
        "hmmlearn.hmm",
        "lightgbm",
        "cryptography.hazmat.primitives.ciphers.aead",
        "webview",
    ]
)

datas = (
    empty_pkg_markers
    + [
        (str(BUILD / "frontend.pak"), "."),
        (str(STAGING / "quantimate" / "core_meta.json"), "quantimate"),
        (str(ROOT / "results"), "results"),
    ]
    + collect_data_files("lightgbm")
    + collect_data_files("tzdata")
)

# A telepített asztali alkalmazás és a --daily-job által nem használt nehéz/dev csomagok kizárása.
excludes = [
    "tensorflow",
    "keras",
    "tensorboard",
    "grpc",
    "h5py",
    "matplotlib",
    "seaborn",
    "IPython",
    "ipykernel",
    "jupyter_client",
    "jupyter_core",
    "nbclient",
    "nbconvert",
    "nbformat",
    "papermill",
    "pytest",
    "_pytest",
    "tkinter",
    "PyInstaller",
    "Cython",
]

a = Analysis(
    [str(STAGING / "launch_quantimate.py")],
    pathex=[str(STAGING)],
    binaries=compiled_binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    excludes=excludes,
    noarchive=False,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="QuantiMate",
    console=True,  # a --daily-job és --setup konzolos futásához; a GUI zárt WebView2 ablakban nyílik
    icon=str(BUILD / "QuantiMate.ico"),
    version=str(BUILD / "version_info.txt"),
    upx=False,  # KÖTELEZŐEN False a Windows Defender téves riasztások minimalizálásához
)
coll = COLLECT(exe, a.binaries, a.datas, strip=False, upx=False, name="QuantiMate")
