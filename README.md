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

---

## Telepítés lépésről lépésre

### 1. Repozitórium klónozása és belépés a gyökérmappába

```powershell
git clone https://github.com/cszmdMt/QuantiMate-.git
cd QuantiMate-
```

### 2. Python virtuális környezet (`.venv`) létrehozása és aktiválása

**Windows (PowerShell):**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
```

**Windows (CMD):**
```bat
python -m venv .venv
.venv\Scripts\activate.bat
```

**Linux / macOS:**
```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
```

### 3. Python függőségek telepítése

A célodtól függően kétféle telepítési szint közül választhatsz:

#### A) Gyors telepítés — csak a webalkalmazáshoz (Backend + tesztek)
A webes backend **nem importálja** a nehéz ML-függőségeket, így a webalkalmazás elindításához önmagában is elég az alábbi parancs:

```powershell
python -m pip install -r backend/requirements-web.txt
python -m pip install pytest
```

#### B) Teljes telepítés — webalkalmazás + kutatási mag (`quantimate`)
Ha a kutatási notebookokat, a `quantimate` csomagot és annak 35+ tesztjét is használni/futtatni szeretnéd:

```powershell
python -m pip install -r requirements.txt
python -m pip install -r backend/requirements-web.txt
python -m pip install -e .
```

*(Opcionális deep-NLP modulok — FinBERT és Chronos zero-shot, ezek nélkül is teljes értékűen fut minden fő funkció):*
```powershell
python -m pip install -r requirements-optional.txt
```

### 4. Frontend függőségek telepítése (Node.js / npm)

```powershell
cd frontend
npm install
cd ..
```

### 5. Környezeti változók beállítása (opcionális)

A webalkalmazás `.env` fájl nélkül is elindul (ilyenkor a Gemini és a SEC EDGAR állapotjelző `offline` állapotban marad). Ha ezeket is aktiválni szeretnéd, másold le a mintafájlt a gyökérmappában:

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

**Linux / macOS:**
```bash
cp .env.example .env
```

Majd töltsd ki a `.env` fájlt:
```env
GEMINI_API_KEY=sajat_gemini_api_kulcs
SEC_CONTACT_EMAIL=sajat@email.hu
```

*(Opcionális backend felülírások `QM_` előtaggal: `QM_RESULTS_DIR`, `QM_DATA_DIR`, `QM_STORAGE_DIR`, `QM_DATABASE_FILE`, `QM_CORS_ORIGINS`. A helyi SQLite adatbázis automatikusan létrejön a `storage/db/quantimate.sqlite` helyen az első naplóműveletkor.)*

---

## Projekt indítása (fejlesztői mód)

A webalkalmazás elindításához **két külön terminál** szükséges: az egyikben a FastAPI backend, a másikban a Vite frontend fut.

### 1. terminál — Backend (FastAPI + Uvicorn)

Aktiváld a `.venv` környezetet, lépj be a `backend/` mappába, és indítsd el az API szervert a **8000**-es porton:

**Windows (PowerShell):**
```powershell
.\.venv\Scripts\Activate.ps1
cd backend
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Linux / macOS:**
```bash
source .venv/bin/activate
cd backend
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### 2. terminál — Frontend (React + Vite)

Lépj be a `frontend/` mappába, és indítsd el a fejlesztői szervert az **5173**-as porton:

```powershell
cd frontend
npm run dev
```

A Vite automatikusan továbbítja a `/api/*` kéréseket a `http://127.0.0.1:8000` címre (`VITE_API_PROXY_TARGET` segítségével felülírható).

### Elérhető címek indítás után
- **Webalkalmazás (Frontend):** `http://localhost:5173/`
- **Backend API alap:** `http://127.0.0.1:8000/api/v1`
- **Rendszerállapot ellenőrzés:** `http://127.0.0.1:8000/api/v1/health`
- **Interaktív Swagger API dokumentáció:** `http://127.0.0.1:8000/docs`

---

## Production build és előnézet (Frontend)

A frontend statikus production csomagjának (`frontend/dist/`) elkészítése és lokális előnézete:

```powershell
cd frontend
npm run build
npm run preview
```

---

## Tesztek futtatása

### Backend tesztek (unit, integrációs, API és AST őrszem-teszt)
A `backend/` mappából indítva (a `backend/pytest.ini` alapján):

```powershell
.\.venv\Scripts\Activate.ps1
cd backend
pytest
```

### Kutatási mag tesztjei (`quantimate`, teljes telepítés esetén)
A gyökérmappából indítva (a `pyproject.toml` beállításai alapján):

```powershell
.\.venv\Scripts\Activate.ps1
pytest
```

---

## Gyakori hibák és tippek

- **A frontend `API OFFLINE` állapotot mutat:** Ellenőrizd, hogy az 1. terminálban fut-e a backend (`uvicorn app.main:app --reload --host 127.0.0.1 --port 8000`), és elérhető-e a `http://127.0.0.1:8000/api/v1/health`.
- **`ModuleNotFoundError: No module named 'app'`:** A `uvicorn` és a backend `pytest` parancsokat mindenképp a **`backend/` mappán belülről** kell futtatni.
- **PowerShell script futtatási tiltás `.venv` aktiválásnál:** Futtasd egyszer: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, vagy indítsd közvetlenül `..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000` módon a `backend/` mappából.
- **Üres `Forecast`, `Backtest` vagy élő `Ledger` nézet:** Ezekhez a modulokhoz a frontend és az API-szerződés már kész, a végpontok hiányában szándékosan tájékoztató drótvázat mutatnak — eközben az `Experiments`, a `Bizalmi mérő`, a `Risk Tools` és a `Journal` teljes értékűen működik.
