# QuantiMate — Rendszerterv

**Projekt:** QuantiMate Webalkalmazás és kutatási platform (`quantimate v8.5.0` + `QuantiMate API v0.1.0` + `quantimate-frontend v0.1.0`)  
**Dokumentum típusa:** Rendszerterv (`docs/rendszerterv.md`)  
**Verzió:** 1.0  

---

## 1. Rendszerarchitektúra áttekintése

A **QuantiMate** monorepo felépítésű rendszer, amely élesen elkülöníti az offline futtatott, determinisztikus **kutatási magot** (`quantimate/`, `experiments/`, `results/`, `tests/`) a mindennapi használatra szánt **webalkalmazástól** (`backend/`, `frontend/`, `storage/`).

```mermaid
flowchart TB
    subgraph Client["Frontend SPA (React 18 + Vite + Three.js, :5173)"]
        UI["Features & Shared UI<br/>(Landing, Dashboard, Forecast, Backtest, Ledger, Tools, Journal)"]
        Scene["3D Motor (shared/scene)<br/>NeuralScene Facade + BoostingForest"]
        FDomain["Frontend Domain & Policies<br/>(Models, PositionSizing, PriceLevels, TrustPolicy, Glossary)"]
        Services["Services & Mappers<br/>(ServiceContainer, HttpClient)"]
        UI --> FDomain
        UI --> Services
        UI --> Scene
    end

    subgraph API["Backend REST API (FastAPI + Uvicorn, :8000)"]
        Pres["Presentation Layer<br/>(Routers /api/v1, Schemas, ErrorHandler, DI Container)"]
        App["Application Layer<br/>(Use Cases, DTOs)"]
        Dom["Domain Layer<br/>(Entities, Value Objects, Ports, Exceptions)"]
        Infra["Infrastructure Layer<br/>(FileExperimentRepository, SqlTradeRepository, HealthProbes, Settings)"]
        Pres --> App
        Pres --> Infra
        App --> Dom
        Infra --> Dom
    end

    subgraph Storage["Adat- és fájltárak"]
        Res["results/<br/>(test1, test2 CSV/JSON)"]
        DB["storage/db/quantimate.sqlite<br/>(trades, alert_rules)"]
        Core["quantimate/ (v8.5.0)<br/>(Csak verzióolvasás fájlból — import TILTOTT!)"]
        Data["data/ (.gitignore)<br/>(helyi parquet cache)"]
    end

    Services -->|HTTP/JSON via Vite /api proxy| Pres
    Infra -->|read-only| Res
    Infra -->|sqlite3 + Lock| DB
    Infra -->|regex read __init__.py| Core
    Infra -->|glob probe| Data
```

### Fő architekturális döntések
1. **A `quantimate/` kutatási mag teljes elszigetelése:** A webalkalmazás backendje **semmilyen formában nem importálhatja** a `quantimate` csomagot (ezt a `backend/tests/unit/test_no_quantimate_import.py` AST-alapú őrszem-teszt garantálja). A kutatási mag verzióját a `QuantimateCoreProbe` reguláris kifejezéssel, kódfuttatás nélkül olvassa ki a `quantimate/__init__.py` fájlból. Így a nehéz ML-függőségek (TensorFlow, LightGBM, stb.) nem terhelik a webszervert, és a kutatás `code_fingerprint`-je érintetlen marad.
2. **Egységes origin fejlesztésben:** A Vite dev szerver (`:5173`) a `/api` kéréseket proxyzza a FastAPI szerverre (`http://127.0.0.1:8000`), elkerülve a felesleges CORS-problémákat; emellett a backend explicit CORS middleware-rel (`GET`, `POST`, `PATCH`, `DELETE`) támogatja a közvetlen hívásokat is.
3. **Külső ORM nélküli, nulla extra függőségű lokális perzisztencia:** A kereskedési napló a Python beépített `sqlite3` modulját használja (`storage/db/quantimate.sqlite`), saját szálbiztos `SqliteDatabase` osztályon keresztül.

---

## 2. Technológiai stack

| Réteg | Technológia / Csomag | Verzió | Szerep |
|---|---|---|---|
| **Backend Web** | Python, FastAPI, Uvicorn | Python ≥ 3.11 (3.12), FastAPI `0.115.6`, Uvicorn `0.34.0` | Aszinkron/szinkron REST API, OpenAPI dokumentáció |
| **Backend Konfig & Validáció** | Pydantic v2, `pydantic-settings` | `pydantic-settings 2.7.1` | Környezeti változók (`QM_*`, `.env`), API séma validáció |
| **Backend Perzisztencia** | Python `sqlite3`, `csv`, `json` | Beépített (stdlib) | `trades`/`alert_rules` tárolás, `results/` feldolgozás |
| **Backend Tesztelés** | `pytest`, `httpx` | `pytest 9.1.1`, `httpx 0.29.0` | Unit, integrációs, API és AST őrszem-tesztek |
| **Frontend Alap** | React, React Router, Vite | React `18.3.1`, Router `6.28.0`, Vite `5.4.11` | SPA felület, moduláris kliensoldali routing |
| **Frontend 3D Motor** | Three.js (`EffectComposer`, `UnrealBloomPass`) | `three 0.170.0` | Interaktív 3D neurális háló, bloom és 3D Boosting-erdő |
| **Kutatási Mag (külön futtatva)** | `quantimate` (`numpy`, `pandas`, `lightgbm`, `tensorflow`, `hmmlearn`, `arch`, `statsmodels`, `google-genai`) | `quantimate 8.5.0` | Offline walk-forward kísérletek, modellezés, validáció |

---

## 3. OOP elvek és tervezési minták a rendszerben

A teljes webalkalmazás a **SOLID** elvek és klasszikus **GoF / architekturális tervezési minták** mentén épül fel:

| Tervezési minta / Elv | Konkrét megvalósítás a kódbázisban | Cél és előny |
|---|---|---|
| **Clean / Hexagonal Architecture (DIP)** | `backend/app/domain/ports/` (`IExperimentRepository`, `ITradeRepository`, `IHealthProbe`) ← `infrastructure/` | A domain és a use case-ek csak absztrakt `ABC` interfészeket ismernek; a tárolás vagy szondák szabadon cserélhetők. |
| **Repository** | `FileExperimentRepository`, `SqlTradeRepository` | Egységes objektumorientált adathozzáférés a `results/` fájlrendszer és az SQLite adatbázis fölött. |
| **Composition Root (DI)** | `backend/app/presentation/di/container.py` (`build_container`), `frontend/src/services/ServiceContainer.js` | Egyetlen központi helyen történik a konkrét osztályok példányosítása és bekötése (tesztben egy sorral helyettesíthető). |
| **Factory Method** | `backend/app/main.py` (`create_app(settings)`), `frontend/src/shared/charts/ChartFactory.js` | Tesztelhető, tiszta konfigurációval példányosítható FastAPI alkalmazás és egységes grafikon-építés. |
| **Facade** | `frontend/src/shared/scene/NeuralScene.js` | A Three.js renderer, `EffectComposer`, `CameraDirector`, `NeuralClusters`, `SynapticPulses`, `BoostingForest` és `Starfield` komplexitását egy apró, React-független API mögé zárja. |
| **Strategy / Policy** | `RiskSeverityPolicy.js`, `TrustPolicy.js`, `PositionSizing.js`, `PriceLevels.js`, `SIZING_STRATEGIES` | Üzleti és kockázati értékelési szabályok tiszta, állapotmentes függvényekbe/szabálycsoportokba zárva. |
| **Observer (Pub-Sub)** | `frontend/src/core/events/EventBus.js` + `useSceneEvent.js` | Laza csatolás a WebGL 3D jelenet eseményei (`frame`, `hover`, `focus`, `mode`) és a React HUD komponensek között. |
| **Adapter / Mapper** | `backend/.../schemas/mappers.py`, `frontend/src/services/mappers/*.js` | Tiszta elhatárolás a hálózati JSON szerződés és a belső immutábilis domain modellek között. |
| **Command / DTO** | `NewTradeCommand`, `experiment_dto.py` | Egyértelmű, validált adatátadás a réteghatárokon, üzleti invariánsok védelme `frozen=True, slots=True` dataclassokkal. |

---

## 4. Backend részletes tervezése (`backend/app/`)

A backend 4 koncentrikus rétegre tagolódik; a függőségek iránya szigorúan befelé mutat (`presentation` → `application` → `domain` ← `infrastructure`).

### 4.1 Rétegek és fő modulok

```mermaid
classDiagram
    class IExperimentRepository {
        <<interface>>
        +list_runs() list~ExperimentRun~
        +get_run(run_id: str) ExperimentRun
    }
    class ITradeRepository {
        <<interface>>
        +list() list~Trade~
        +get(trade_id: int) Trade
        +add(trade: Trade) Trade
        +update(trade: Trade) Trade
        +delete(trade_id: int) None
    }
    class IHealthProbe {
        <<interface>>
        +check() ComponentHealth
    }

    class FileExperimentRepository
    class SqlTradeRepository
    class SqliteDatabase
    class HealthProbes["ApiProbe / QuantimateCoreProbe / PublishedResultsProbe / MarketDataCacheProbe / ConfiguredServiceProbe / StorageProbe"]

    class ListExperiments
    class CompareExperiments
    class GetModelSelection
    class GetCalibration
    class ManageJournal
    class CheckHealth

    IExperimentRepository <|.. FileExperimentRepository
    ITradeRepository <|.. SqlTradeRepository
    SqlTradeRepository --> SqliteDatabase
    IHealthProbe <|.. HealthProbes

    ListExperiments --> IExperimentRepository
    CompareExperiments --> IExperimentRepository
    GetModelSelection --> IExperimentRepository
    GetCalibration --> IExperimentRepository
    ManageJournal --> ITradeRepository
    CheckHealth --> IHealthProbe
```

1. **Domain réteg (`backend/app/domain/`):**
   - `entities/experiment.py`: `ExperimentRun`, `BandResult`, `PairOutcome`, `VersionSummary`, `SelectionStats`, `CalibrationStats`, `CoverageSummary`, `wilson_interval()`.
   - `entities/trade.py`: `Side` (`long` | `short`), `Trade` (immutábilis, `__post_init__` invariáns-ellenőrzéssel, számított `pnl`, `return_pct`, `initial_risk`, `r_multiple`, `close()`), `JournalStats.from_trades()`.
   - `value_objects/horizon.py`: `Target`, `Horizon`, `Band`.
   - `ports/repositories.py` & `ports/providers.py`: `IExperimentRepository`, `ITradeRepository`, `IHealthProbe`, `ComponentState`, `ComponentHealth`.
   - `exceptions.py`: `DomainError`, `NotFoundError`, `ValidationError`, `DataUnavailableError`.
2. **Application réteg (`backend/app/application/`):**
   - `use_cases/list_experiments.py`, `compare_experiments.py`, `get_model_selection.py`, `get_calibration.py`, `check_health.py`, `manage_journal.py` (`NewTradeCommand`, `ManageJournal`).
   - `dto/experiment_dto.py`: `ExperimentSummaryDTO`, `ExperimentComparisonDTO`, `BandComparisonDTO`, `ModelSelectionDTO`, `CalibrationReportDTO`, `CoverageDTO`.
3. **Infrastructure réteg (`backend/app/infrastructure/`):**
   - `config/settings.py`: `Settings(BaseSettings)` (`QM_` előtag + gyökér `.env` olvasás `GEMINI_API_KEY`, `SEC_CONTACT_EMAIL`).
   - `persistence/file_experiment_repo.py`: szálbiztos (`threading.Lock`) cache-elt `results/` olvasó (séma 1 és séma 3 párhuzamos elrendezés, pontosvesszős tizedesvesszős UTF-8 BOM CSV).
   - `persistence/database.py`: `SqliteDatabase` kontextuskezelő (`sqlite3` + `threading.Lock` sorosítás + automatikus séma-létrehozás + commit/rollback).
   - `persistence/sql_trade_repo.py`: `SqlTradeRepository` (`ITradeRepository` implementáció).
   - `health_probes.py`: 6 szondaosztály (7 komponens ellenőrzése hálózati hívás nélkül).
4. **Presentation réteg (`backend/app/presentation/`):**
   - `di/container.py` és `di/fastapi_deps.py`: Composition Root és FastAPI `Depends()` hidak.
   - `api/middleware/error_handler.py`: `DomainError` → HTTP státuszkód (`NotFoundError → 404`, `ValidationError → 422`, `DataUnavailableError → 503`, egyéb → `400`) és `{"error": {"code", "message"}}`.
   - `api/v1/routers/`: `health.py`, `experiments.py`, `journal.py`.
   - `api/v1/schemas/mappers.py`: Pydantic v2 válaszsémák és `slots=True` dataclass → séma konverterek.

---

## 5. Adatterv és perzisztencia

### 5.1 Közzétett kísérleti adatok (`results/` — csak olvasható)
A `FileExperimentRepository` két elrendezést ismer fel automatikusan:
- **Séma 1 (egy sáv):** `results/<run_id>/experiment.json` + `results.csv` (pl. `results/test1`).
- **Séma 3 (párhuzamos sávok):** `results/<run_id>/parallel/<band>/experiment.json` + `results.csv` (pl. `results/test2/parallel/price_h01..volatility_h21`).
- A CSV fájlok pontosvesszővel elválasztottak, magyar tizedesvesszős számformátummal és UTF-8 BOM kódolással. Az összehasonlítás a `complete` státuszú `ensemble_mean` sorokra, a modellválasztás és kalibráció az `individual` sorokra épül.

### 5.2 Relációs SQLite adatbázis (`storage/db/quantimate.sqlite`)
A helyi adatbázis helye alapértelmezésben `storage/db/quantimate.sqlite` (felülírható a `QM_DATABASE_FILE` környezeti változóval). Az alkalmazás első adatbázis-kapcsolatkor automatikusan létrehozza a táblákat:

```mermaid
erDiagram
    trades {
        INTEGER id PK
        TEXT ticker
        TEXT side
        TEXT entry_date
        REAL entry_price
        REAL quantity
        REAL stop_price
        REAL target_price
        TEXT exit_date
        REAL exit_price
        TEXT notes
    }
    alert_rules {
        INTEGER id PK
        TEXT kind
        TEXT ticker
        REAL threshold
        TEXT channel
        INTEGER enabled
        TEXT created_at
    }
```

### 5.3 Futásidejű tárhely (`storage/`)
- `storage/db/` — helyi SQLite adatbázis (`quantimate.sqlite`).
- `storage/models/` — jövőbeli élesített modell-súlyok és scalerek helye.
- `storage/job_logs/` — jövőbeli háttérfutások naplói.
Mindhárom mappa `.gitkeep` kivételével kizárva a Git verziókezelésből.

---

## 6. REST API specifikáció (`/api/v1`)

### 6.1 Megvalósított végpontok

| Metódus | Útvonal | Státusz | Leírás |
|---|---|---|---|
| `GET` | `/api/v1/health` | `200` | Rendszerállapot (`ok` / `degraded`), API verzió, aktív komponensek száma és a 7 szonda részletes listája. |
| `GET` | `/api/v1/experiments` | `200` | Közzétett kísérleti futások összefoglaló listája (`id`, `title`, `schema_version`, `versions`, `seeds`, `date_pairs`, `bands`). |
| `GET` | `/api/v1/experiments/{run_id}/comparison` | `200`, `404` | V8 vs. V8.5 összehasonlítás sávonként, átlagos veszteségekkel és dátumpáronkénti pontsorozattal. |
| `GET` | `/api/v1/experiments/{run_id}/selection` | `200`, `404` | Modellválasztási statisztika sávonként (`arms`, `trees`, `median_trees`, `tree_free_share`, `configs`, `combines`). |
| `GET` | `/api/v1/experiments/{run_id}/calibration` | `200`, `404` | Kalibrált és nyers 90%/50%-os sávok találati aránya dátumpár-szinten, 95%-os Wilson-CI-vel és `honest` jelzővel. |
| `GET` | `/api/v1/journal/trades` | `200` | Összes rögzített ügylet (legújabb belépéssel elöl), számított `pnl`, `return_pct`, `initial_risk`, `r_multiple` mezőkkel. |
| `POST` | `/api/v1/journal/trades` | `201`, `422` | Új ügylet rögzítése validált `TradeIn` törzzsel. |
| `PATCH` | `/api/v1/journal/trades/{trade_id}/close` | `200`, `404`, `422` | Nyitott ügylet lezárása kilépési dátummal és árral (`TradeClose`). |
| `DELETE` | `/api/v1/journal/trades/{trade_id}` | `204`, `404` | Ügylet végleges törlése. |
| `GET` | `/api/v1/journal/stats` | `200` | Összesített naplóstatisztika (`win_rate`, `total_pnl`, `average_r`, `profit_factor`, `with_stop_share`, `rule_breaks`, `notes`). |

### 6.2 Kliensoldalon már előkészített (tervezett) végpont-szerződések
A frontend `services/` és `mappers/` rétege már tartalmazza az alábbi végpontok hívását és hibamentes kezelését:
- `GET /api/v1/forecasts/{ticker}/latest` — legfrissebb 1/5/21 napos kvantilis- és konformális előrejelzés.
- `GET /api/v1/backtests/latest?sizing={merton|conformal}` — kockázati riport és tőkegörbe.
- `GET /api/v1/ledger/status` — SHA-256 hash-lánc integritás, élő lefedettség és PSI/CUSUM drift-adatok.

### 6.3 Egységes hibaválasz formátum
Minden domain/alkalmazási hiba azonos szerkezetű JSON választ ad vissza:
```json
{
  "error": {
    "code": "not_found",
    "message": "Nincs ilyen kísérleti futás: 'ismeretlen'"
  }
}
```

---

## 7. Frontend részletes tervezése (`frontend/src/`)

A kliensalkalmazás tiszta rétegezéssel választja szét a hálózati/infrastrukturális réteget, a keretrendszer-független domain logikát, az API-kapcsolatokat, a 3D WebGL motort és a React prezentációs komponenseket.

### 7.1 Rétegek felépítése
- **`app/`:** alkalmazás-bootstrap (`App.jsx`, `router.jsx`, `routes.js`, `global.css`) és Context providerek:
  - `ErrorBoundary`: globális React hibahatár;
  - `ServiceProvider`: a `ServiceContainer` példány biztosítása DI-vel;
  - `SceneProvider`: egyetlen tartós Three.js `NeuralScene` példány menedzselése (`useScene`, `useClusterSignal`);
  - `UserModeProvider`: `beginner` / `expert` nézetállapot `localStorage` (`qm.userMode`) mentéssel.
- **`core/` (tiszta JS, 0 React):**
  - `http/HttpClient.js`: `GET`, `POST`, `PATCH`, `DELETE` támogatás, `AbortSignal`, időkorlát (`timeoutMs`), JSON válasz-feldolgozás és `AppError` hibanormalizálás;
  - `errors/AppError.js`: típusos kliensoldali hibahierarchia;
  - `events/EventBus.js`: Observer minta;
  - `config/env.js`: `VITE_API_BASE_URL` (alapértelmezés: `/api/v1`) és timeout beállítások.
- **`domain/` (tiszta JS, 0 React):**
  - `models/`: `ExperimentRun`, `ModelSelection`, `CalibrationReport`, `ForecastModel`, `BacktestReport`, `LedgerChain`, `SystemHealth`, `Trade` (+ `JournalStats`);
  - `policies/`: `Formatters`, `Glossary`, `NormalDistribution`, `PositionSizing`, `PriceLevels`, `RiskSeverityPolicy`, `TrustPolicy`.
- **`services/`:** `BaseApiService` alaposztály, konkretizált kliensek (`HealthService`, `ExperimentService`, `ForecastService`, `BacktestService`, `LedgerService`, `JournalService`), `mappers/*` JSON → Domain átalakítók és a `ServiceContainer` Composition Root.
- **`features/`:** Feature-sliced modulok (`landing`, `dashboard`, `experiments`, `forecast`, `backtest`, `ledger`, `trust`, `tools`, `journal`), ahol az oldal-komponens (`pages/`), a prezentációs részek (`components/`) és az állapot/adatlekérő logika (`hooks/`) külön fájlokban élnek.
- **`shared/`:**
  - `layouts/`: `RootLayout` (állandó WebGL háttérvászon) és `AppLayout` (felső navigáció + `Disclaimer`);
  - `components/`: `PageHeader`, `EndpointState`, `SkeletonPreview`, `Term`, `ExpertOnly`, `Disclaimer`;
  - `charts/`: `ChartFactory.js`, `ForecastBandChart`, `EquityCurveChart`, `DriftCusumChart`;
  - `hooks/`: `useAsync`, `useElementWidth`, `useSceneEvent`, `useSystemHealth`.

### 7.2 A 3D WebGL motor (`frontend/src/shared/scene/`)
A 3D motor teljesen React-független, egyetlen `NeuralScene` **Facade** osztályon keresztül vezérelhető:
- **Komponensek:** `Starfield`, `CoreSingularity` (lélegző központi mag), `NeuralClusters` (7 fürt a `clusterCatalog.js` alapján), `SynapticPulses` (impulzuszáporok `SignalPath` pályákon), `BoostingForest` (valós LightGBM medián fa-számból generált 3D fák), `CameraDirector` (orbitális sodródás, fókuszálás, `frameView`), `glowTextures`, `pointMaterial`, determinisztikus `random`.
- **Utófeldolgozás és teljesítményvédelem:** `EffectComposer` + `RenderPass` + `UnrealBloomPass` + `OutputPass`. Ha az átlagos FPS tartósan 40 alá esik, a `pixelRatioCap` automatikusan csökken (`2 → 1,25 → 1`). `prefers-reduced-motion` esetén az átmenetek azonnaliak, a keringés/ringatózás leáll.
- **Módok:** `landing` (teljes interaktivitás, raycasting hover/click) és `ambient` (belső oldalak háttere: lassított időskála `0.6×`, csökkentett parallaxis, fókusz az aktuális modul fürtjén, szunnyadó fényerő adat nélküli oldalakon).

---

## 8. Biztonság, konfiguráció és környezeti változók

### 8.1 Környezeti változók
| Változó | Hely | Alapértelmezés | Szerep |
|---|---|---|---|
| `QM_RESULTS_DIR` | Backend env | `<repo>/results` | Közzétett kísérletek mappája |
| `QM_DATA_DIR` | Backend env | `<repo>/data` | Helyi piaci adat-cache (szonda) |
| `QM_STORAGE_DIR` | Backend env | `<repo>/storage` | Futásidejű tárhely gyökere |
| `QM_QUANTIMATE_DIR` | Backend env | `<repo>/quantimate` | Kutatási mag (csak verzió-olvasás) |
| `QM_DATABASE_FILE` | Backend env | `<storage>/db/quantimate.sqlite` | SQLite adatbázis útvonala |
| `QM_CORS_ORIGINS` | Backend env | `["http://localhost:5173"]` | Engedélyezett frontend origin-ek |
| `GEMINI_API_KEY` | Gyökér `.env` | *(opcionális)* | Gemini szentiment API kulcs (állapotszonda) |
| `SEC_CONTACT_EMAIL` | Gyökér `.env` | *(opcionális)* | SEC EDGAR User-Agent kontakt (állapotszonda) |
| `VITE_API_PROXY_TARGET` | Frontend dev | `http://127.0.0.1:8000` | Vite `/api` proxy célcíme |
| `VITE_API_BASE_URL` | Frontend build | `/api/v1` | Kliensoldali API alap-útvonal |

### 8.2 Biztonsági és adatvédelmi intézkedések
- **Titok- és adatvédelem (`.gitignore`):** `.env`, `.env.*` (kivéve `!.env.example`), `/data/`, `/storage/**` (`.gitkeep` kivételével), `*.db`, `*.sqlite*`, modell-súlyok (`*.h5`, `*.keras`, `*.pkl`, `*.joblib`, `*.pt`, `*.pth`) kizárva a repóból.
- **SQL injection elleni védelem:** A `SqlTradeRepository` kizárólag paraméterezett SQL lekérdezéseket használ; a bemeneteket kétszintű validáció védi (Pydantic `TradeIn`/`TradeClose` + `Trade.__post_init__`).
- **CORS korlátozás:** A backend csak a konfigurált origin-ekről fogad `GET`, `POST`, `PATCH`, `DELETE` kéréseket.

---

## 9. Tesztelési terv és üzemeltetési modell

### 9.1 Tesztrétegek
1. **Backend tesztkészlet (`backend/tests/`, futtatás `backend/` mappából `pytest`-tel):**
   - `tests/unit/test_no_quantimate_import.py`: AST-alapú őrszem-teszt (tiltja a `quantimate` importját a `backend/app/` alól).
   - `tests/unit/test_experiment_entities.py`, `test_compare_experiments.py`, `test_trade.py`: domain entitások, Wilson-CI, összehasonlítás, `Trade` és `JournalStats` egységtesztek.
   - `tests/integration/test_file_experiment_repo.py`, `test_sql_trade_repo.py`: `results/` CSV/JSON beolvasás és SQLite CRUD integrációs tesztek.
   - `tests/api/test_endpoints.py`: FastAPI végponttesztek (`health`, `experiments`, `comparison`, `selection`, `calibration`, `journal`) `httpx` / `TestClient` segítségével.
2. **Kutatási mag tesztkészlet (`tests/` a gyökérben):**
   - 35+ pytest modul (`test_no_leakage.py`, `test_pit.py`, `test_golden.py`, `test_conformal*.py`, `test_ledger.py`, `test_backtest.py`, stb.) a `quantimate` tudományos helyességének és reprodukálhatóságának biztosítására.
3. **Frontend ellenőrzés (`frontend/`):**
   - Production build ellenőrzés (`npm run build`), valamint előkészített `frontend/tests/` (`domain/`, `services/`, `components/`) struktúra.

### 9.2 Helyi fejlesztői és futtatási modell
- **Backend:** Python virtuális környezet (`.venv`), indítás a `backend/` mappából `uvicorn app.main:app --reload --host 127.0.0.1 --port 8000` paranccsal.
- **Frontend:** Node.js környezet, indítás a `frontend/` mappából `npm run dev` paranccsal (`http://localhost:5173/`). A Vite automatikusan továbbítja a `/api/*` kéréseket a 8000-es portra.
- **Production előnézet:** A `frontend/` mappában `npm run build` legenerálja a statikus `frontend/dist/` csomagot, amely bármely statikus kiszolgáló vagy reverse proxy (pl. Nginx) mögül szolgálható ki a FastAPI backend mellé.
