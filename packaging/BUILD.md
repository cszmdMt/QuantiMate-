# Windows-kiadás előállítása

## Előfeltételek (csak a build-gépen)

- A projekt virtuális környezete a teljes függőségkészlettel:
  `python -m pip install -r backend/requirements-daily.txt`
- PyInstaller: `python -m pip install pyinstaller==6.22.3`
- Node.js (a felület fordításához) és `npm install` a `frontend/` mappában
- Inno Setup 6: `winget install --id JRSoftware.InnoSetup -e --scope user`

## Egy paranccsal

```powershell
.venv\Scripts\python packaging\build_release.py
```

Lépések: felület fordítása → `THIRD_PARTY_NOTICES.txt` (a ténylegesen telepített csomagok
licencei) → ikon és Windows-verzióadatok → PyInstaller (`packaging/QuantiMate.spec`) →
licencfájlok a program mellé → Inno Setup (`packaging/QuantiMate.iss`).

| Kimenet | Hely |
|---|---|
| a program (egy mappás) | `packaging/dist/QuantiMate/` |
| a telepítő | `packaging/output/QuantiMate-Setup-<verzió>.exe` |

A verziószám a `packaging/build_release.py` `VERSION` állandója; legyen összhangban a
`CHANGELOG.md`-vel, az API (`container.py`) és a felület (`package.json`) verziójával.

## Füstpróba

```powershell
.venv\Scripts\python packaging\smoke_test.py
```

Python nélküli PATH-szal és üres felhasználói mappával indítja a programot, és ellenőrzi
a felületet, az API-t, a napi feladat próbafutását (internet kell), valamint hogy a csomagba
került `quantimate/` bájtra azonos a repóbelivel.

## Kiadás

GitHub Actions-szel (Windows-gépen, helyi build nélkül): a `VERSION` emelése és a
`packaging/RELEASE_NOTES_v<verzió>.md` megírása után *Actions → Windows release → Run workflow*
(vagy egy `v<verzió>` címke feltöltése). A munkafolyamat (`.github/workflows/release.yml`)
lefuttatja a `build_release.py`-t, kiszámolja az SHA-256-ot, és létrehozza a release-t.

Kézzel:

```powershell
.venv\Scripts\python backend\tools\pre_push_check.py
git push origin main
gh release create v<verzió> packaging\output\QuantiMate-Setup-<verzió>.exe `
  --title "QuantiMate <verzió>" --notes-file packaging\RELEASE_NOTES_v<verzió>.md
```

## Mi hol van a telepített programban

- program: `%LOCALAPPDATA%\Programs\QuantiMate` (felhasználói szintű telepítés)
- felhasználói adatok: `%LOCALAPPDATA%\QuantiMate` (napló, adatbázis, modellek, cache, `.env`)
- a napi feladat: Feladatütemező, „QuantiMate napi elorejelzes” → `QuantiMate.exe --daily-job`
