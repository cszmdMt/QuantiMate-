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
