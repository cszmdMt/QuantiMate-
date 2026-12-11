# QuantiMate

Moduláris kvantitatív pénzügyi idősor-elemző és valószínűségi előrejelző kutatási rendszer (`quantimate v8.5.0`) és a rá épülő interaktív webalkalmazás (**FastAPI** backend + **React / Vite / Three.js** frontend).

> **Nem befektetési tanácsadás.** A QuantiMate statisztikai becsléseket, kalibrációs mutatókat és kockázatkezelési kereteket jelenít meg. A döntés és annak felelőssége minden esetben a felhasználóé.

---

## Fő funkciók és modulok

- **3D Neurális Háló Kezdőoldal (`/`):** Interaktív Three.js WebGL háttér a 7 modul-fürttel, parancssávval és a backend valós idejű `SYSTEMS` állapotpanelével (`/api/v1/health`).
- **Kísérletek és Modellválasztás (`/dashboard`):** A közzétett ismételt walk-forward futások (`results/test1`, `results/test2`) `V8` vs. `V8.5` összehasonlítása, 3D Boosting-erdő és LightGBM modellválasztási folyamábra.
- **Bizalmi mérő és Élő napló (`/ledger`):** Wilson 95%-os konfidenciaintervallumos sáv-kalibrációs értékelés köznyelvi indoklással (`MEGBÍZHATÓ` / `ÓVATOSAN` / `NE HAGYATKOZZ RÁ`), valamint az élő SHA-256 hash-lánc és PSI/CUSUM drift-monitor felülete.
- **Kockázati eszközök (`/tools`):** Offline is használható **Pozícióméret-kalkulátor** (stop-alapú és 95% CVaR-alapú kettős méretezés) és **Stop-loss segéd** érintési valószínűségekkel (tükrözési elv) és árlétrával.
- **Kereskedési napló (`/journal`):** Saját ügyletek rögzítése, lezárása, törlése helyi SQLite adatbázisban (`storage/db/quantimate.sqlite`), P/L, R-szorzó és fegyelmi statisztikák, egykattintásos átvétellel a Kockázati eszközökből.
- **Előkészített modulok (`/forecast`, `/backtest`):** Valószínűségi legyezőgrafikon és Merton/Conformal backtest felületek hibamentes, tájékoztató üres állapottal.
- **Kezdő / Haladó nézet:** Beépített magyar fogalomtár (`Term` buborékok) és haladó részletek elrejtése kezdő módban.

---

## Projekt felépítése és dokumentáció

```text
Komplex_MI_Alk_Fejl(QuantiMate)/
├── quantimate/          # Kutatási/ML Python csomag (v8.5.0)
├── backend/             # Python FastAPI REST API (Clean Architecture)
├── frontend/            # React + Vite + Three.js webes kliens
├── results/             # Közzétett kísérleti futások (test1, test2)
├── storage/             # Futásidejű tárhely (helyi SQLite DB, modellek, logok)
├── experiments/         # Kutatási notebookok, generátorok és futtatók
├── tests/               # A quantimate kutatási mag pytest tesztjei
└── docs/                # Projekt-dokumentációk
```

### Dokumentációk (`docs/`)
- [Funkcionális és nem-funkcionális követelményspecifikáció](docs/funkciokovetelmeny.md)
- [Funkcionális specifikáció](docs/funkciospecifikacio.md)
- [Rendszerterv](docs/rendszerterv.md)

---

## Előkövetelmények

- **Python** `3.11+` (a pin-elt `requirements.txt` Windows + **Python 3.12** környezetre készült)
- **Node.js** `18+` (ajánlott `20+` vagy `22+`) és **npm**
- **Git**
