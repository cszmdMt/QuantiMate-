# QuantiMate — Funkcionális és nem-funkcionális követelményspecifikáció

**Projekt:** QuantiMate Webalkalmazás (a `quantimate v8.5.0` kvantitatív pénzügyi kutatási rendszer webes felülete)  
**Dokumentum típusa:** Követelményspecifikáció (`docs/funkciokovetelmeny.md`)  
**Verzió:** 1.0  

---

## 1. Áttekintés és célkitűzés

A **QuantiMate** eredetileg egy moduláris, kvantitatív pénzügyi idősor-elemző és valószínűségi előrejelző kutatási rendszerként (`quantimate v8.5.0`) jött létre, amely ismételt walk-forward kísérletekkel, konformálisan kalibrált előrejelzési sávokkal, HMM/Jump piaci rezsimdetektálással, kockázatalapú pozícióméretezéssel és hash-láncolt élő predikciós naplózással vizsgálja a részvénypiaci bizonytalanságot (elsődleges célpapír: `NVDA`).

A webalkalmazás elsődleges célja, hogy ezt a kutatási eredményrendszert **mindennapi használatra alkalmas, átlátható, interaktív és felelős kockázatkezelést támogató webes felületen** tegye elérhetővé:
- a kutatásban publikált kísérleti eredmények (`V8` vs. `V8.5`) böngészése és vizuális értelmezése parancssor vagy Jupyter notebook nélkül;
- a modell megbízhatóságának őszinte, statisztikailag alátámasztott bemutatása (Wilson-konfidenciaintervallum, élő napló és drift-jelzések);
- közvetlenül használható kockázati segédeszközök (pozícióméret-kalkulátor, stop-loss és célszint segéd) biztosítása akkor is, ha az élő előrejelző végpont még nem aktív;
- a rendszer tiszta, objektumorientált, tesztelhető szoftverarchitektúrára (Clean Architecture) építése úgy, hogy a meglévő kutatási mag reprodukálhatósága sértetlen maradjon.

---

## 2. Jelenlegi helyzet és megoldandó problémák

| Kiinduló probléma (kutatási állapot) | Webalkalmazás által nyújtott megoldás |
|---|---|
| A kísérleti eredmények (`results/test1`, `results/test2`) csak CSV, JSON és Excel fájlokban, illetve statikus PNG ábrákon érhetők el. | Interaktív **Experiments** nézet sávonkénti összehasonlítással, dátumpáronkénti veszteséggrafikonnal, modellválasztási folyamábrával és 3D boosting-erdő vizualizációval. |
| A szakkifejezések (kvantilis, konformális kalibráció, CVaR, PSI, CUSUM, Wilson-CI) nehezen értelmezhetők laikus/kezdő felhasználók számára. | **Kezdő / Haladó nézetváltó** és beépített köznyelvi **Fogalomtár (`Term` buborékok)**, valamint egységes, érthető **Bizalmi mérő**. |
| A kockázatkezelési számítások (stop-alapú és CVaR-alapú pozícióméretezés, érintési valószínűség) külön szkriptekhez kötöttek. | Önálló **Kockázati eszközök (`/tools`)** oldal azonnali, böngészőben futó számításokkal, modell-alapú vagy kézi volatilitás-forrással. |
| Az élő predikciók, backtest-riportok és kereskedési fegyelem nyomon követése széttöredezett. | Egységes felület a **Forecast**, **Backtest**, **Ledger (SHA-256 + Drift)** és **Kereskedési napló** modulokhoz, közös rendszerállapot-jelzővel. |

---

## 3. Felhasználói szerepkörök és célcsoportok

| Szerepkör | Leírás és szakmai háttér | Elsődleges célok a rendszerben |
|---|---|---|
| **Kezdő felhasználó (`beginner` mód)** | Pénzügyi/tőzsdei alapokkal rendelkező, de kvantitatív ML-metrikákban nem jártas felhasználó. | Érthető magyarázatok (`Term`), köznyelvi bizalmi ítélet („Megbízható / Óvatosan / Ne hagyatkozz rá”), egyszerű pozícióméret- és stop-loss kalkuláció túlzott szakzsargon nélkül. |
| **Haladó / Kvantitatív elemző (`expert` mód)** | Pénzügyi kockázatkezelésben és statisztikai modellezésben jártas felhasználó. | Részletes metrikák megtekintése (nyers vs. kalibrált lefedettség, dátumpáronkénti veszteségek, LightGBM fa-eloszlások, Merton vs. Conformal méretezés, Sharpe/Sortino/Calmar/CVaR, PSI/CUSUM). |
| **Kutató / Rendszerüzemeltető** | A `quantimate` kutatási mag fejlesztője és kísérletek futtatója. | Közzétett kísérletek (`test1`, `test2`) ellenőrzése, komponensek és külső integrációk (`data/`, `GEMINI_API_KEY`, `SEC_CONTACT_EMAIL`, `storage/`) állapotának monitorozása. |

---

## 4. Hatókör, korlátok és kizárások

### 4.1 A rendszer hatókörébe tartozik
- Webes kliensalkalmazás (SPA) interaktív 3D kezdőoldallal, belső analitikai nézetekkel és helyben futó kockázati kalkulátorokkal.
- REST API backend (`FastAPI`, `/api/v1`) a közzétett kísérleti eredmények, kalibráció, modellválasztás, rendszerállapot-szondák és a kereskedési napló domain rétegének kiszolgálására.
- A még kiépítés alatt álló élő végpontok (`Forecast`, `Backtest`, `Ledger`) kliensoldali szerződésének és hibamentes üres/drótváz állapotának kezelése.

### 4.2 Kizárások és jogi/szakmai korlátok
- **Nem befektetési tanácsadás:** A rendszer statisztikai becsléseket és kockázati kereteket jelenít meg; nem ad vételi/eladási javaslatot, és nem végez automatikus megbízás-végrehajtást (brókeri integráció nincs a hatókörben). Ennek rögzítésére minden belső oldalon állandó jogi figyelmeztetés (`Disclaimer`) jelenik meg.
- **A kutatási mag futtatási tilalma a web backendből:** A webes backend **nem importálhatja és nem futtathatja közvetlenül** a `quantimate` Python csomagot (ezt automatikus AST-alapú őrszem-teszt ellenőrzi); a webes réteg a közzétett kimeneti fájlokra (`results/`), a konfigurációra és a saját tárolójára (`storage/`) támaszkodik.
- **Piaci adatok verziókezelése:** Jogi okokból nyers piaci adatfájlok (`data/`, `*.parquet`, `*.jsonl.gz`) nem kerülnek a Git repóba.

---

## 5. Funkcionális követelmények

A követelmények prioritását a **MoSCoW** besorolás (`Must`, `Should`, `Could`) jelöli, az aktuális megvalósítási állapotot pedig a tényleges kódbázis alapján tüntetjük fel (`Megvalósított`, `Részleges / Felkészített`, `Tervezett`).

### 5.1 Kezdőoldal és interaktív 3D neurális háló HUD (`FK-01`)
- **Prioritás:** Should | **Állapot:** Megvalósított (`LandingPage`, `shared/scene/*`)
- **FK-01.1:** Az alkalmazás `/` útvonalán egy interaktív WebGL (Three.js) 3D neurális háló jelenik meg, amely a QuantiMate **7 valós modulját** (`EXPERIMENTS`, `FORECAST`, `BACKTEST`, `LEDGER`, `MARKET DATA`, `EXPLAIN`, `REGIMES`) jeleníti meg különálló, színezett fürtökként a központi mag körül.
- **FK-01.2:** A felhasználó forgathatja a kamerát, fürtre kattintva ráközelíthet (és `Escape`-pel vagy a visszaállító gombbal visszatérhet a nyitó nézetre), elrejtheti a HUD-ot, illetve megállíthatja az animációt.
- **FK-01.3:** A parancssáv (`CommandBar`) magyar és angol kulcsszavak alapján azonosítja az érintett modulokat és szinaptikus impulzuszáport indít a megfelelő fürtök felé; indító parancsok (`start`, `kezd`, `kezdés`, `launch`, `indít`) vagy a középső **Kezdés** gomb hatására animált átrepüléssel megnyitja a `/dashboard` nézetet.
- **FK-01.4:** A 3D jelenet a belső oldalakon is folyamatosan él (`ambient` mód), a kamera az aktuális oldalhoz tartozó fürt köré úszik, és a fürt fényereje tükrözi, hogy az adott modul rendelkezik-e élő adattal (adat nélkül szunnyadó fürt).

### 5.2 Rendszerállapot-monitoring (`FK-02`)
- **Prioritás:** Must | **Állapot:** Megvalósított (`GET /api/v1/health`, `SystemsPanel`, `AppLayout`)
- **FK-02.1:** A backend mellékhatásmentes állapotszondákkal (`IHealthProbe`) valós időben ellenőrzi a 7 rendszerelem állapotát (`live`, `on_call`, `offline`): API gateway, `quantimate` kutatási mag (kódfuttatás nélkül olvasott verzióval), publikált kísérleti eredmények (`results/`), helyi piaci adat-cache (`data/*.parquet`), Gemini szentiment API-kulcs, SEC EDGAR kontakt és írható futásidejű tárhely (`storage/`).
- **FK-02.2:** Az összesített rendszerállapot (`ok` vagy `degraded`) és az aktív komponensek száma megjelenik a kezdőoldali `SYSTEMS` panelen, valamint a belső oldalak felső sávjának API-állapotjelzőjén (`LINKING`, `API ONLINE`, `API OFFLINE`).

### 5.3 Közzétett kísérletek összehasonlítása — V8 vs. V8.5 (`FK-03`)
- **Prioritás:** Must | **Állapot:** Megvalósított (`GET /api/v1/experiments`, `/{id}/comparison`, `DashboardPage`)
- **FK-03.1:** A rendszer automatikusan felderíti a `results/` mappa alatti közzétett kísérleti futásokat mind séma 1 (`results/<id>/experiment.json` + `results.csv`), mind séma 3 párhuzamos elrendezés (`results/<id>/parallel/<sáv>/...`) esetén, és kezeli a pontosvesszős, tizedesvesszős UTF-8 BOM CSV formátumot.
- **FK-03.2:** A felhasználó a fejlécben válthat a közzétett futások között (`test1`, `test2`).
- **FK-03.3:** A felület sávonként (célváltozó: `price` / `volatility` × horizont: `1`, `5`, `21` nap) megjeleníti az átlagos veszteséget (pinball / QLIKE), a naiv referenciához mért relatív javulást, a referencia elleni győzelmi/döntetlen arányt, az iránytalálati arányt, valamint a dátumpáronkénti veszteséggrafikont (`PairLossChart`).
- **FK-03.4:** A felület egyértelműen jelzi, hogy a kisebb veszteség leíró összevetés, nem statisztikai szignifikanciateszt.

### 5.4 Modellválasztási elemzés és 3D Boosting-erdő (`FK-04`)
- **Prioritás:** Should | **Állapot:** Megvalósított (`GET /api/v1/experiments/{id}/selection`, `BoostingForestHero`, `SelectionFlow`)
- **FK-04.1:** A backend az egyedi futássorokból (`individual`) sávonként és verziónként kiszámítja a választott jellemzőcsoportok (`arms`) eloszlását, a LightGBM-fák számának eloszlását és mediánját, a fa nélküli (naiv/referencia) választások arányát, valamint a konfiguráció- és kombináció-statisztikákat.
- **FK-04.2:** A frontend animált folyamábrán (`SelectionFlow`: jellemzőcsoport → sáv → LightGBM-fák) és a 3D jelenetbe integrált `BoostingForest` modulban (valós medián fa-számból generált ágszintekkel) jeleníti meg az eredményeket.

### 5.5 Bizalmi mérő és kalibrációs értékelés (`FK-05`)
- **Prioritás:** Must | **Állapot:** Megvalósított (`GET /api/v1/experiments/{id}/calibration`, `TrustPolicy`, `TrustMeter`)
- **FK-05.1:** A backend dátumpár-szinten (a seedek átlagolásával, független megfigyeléseken) kiszámítja a kalibrált és nyers 90%-os és 50%-os sávok tényleges találati arányát, 95%-os **Wilson-konfidenciaintervallummal** és `honest` jelzővel (a névleges szint az intervallumon belül van-e).
- **FK-05.2:** A frontend `TrustPolicy.assessTrust()` szabályrendszere a múltbeli kalibrációt és — ha elérhető — az élő napló integritását, élő lefedettségét és drift-állapotát egyetlen köznyelvi ítéletté fogja össze (`MEGBÍZHATÓ`, `ÓVATOSAN`, `NE HAGYATKOZZ RÁ`, `NINCS ELÉG ADAT`), magyar nyelvű indoklási listával.
- **FK-05.3:** Ha élő napló még nem áll rendelkezésre, a bizalmi szint legfeljebb `ÓVATOSAN` lehet, őszintén figyelmeztetve az élő ellenőrzés hiányára.
- **FK-05.4:** A `TrustMeter` félköríves mutatón és horizontonkénti lefedettségi sávokon jeleníti meg a névleges 90%-os célt, a tényleges arányt és a 95%-os Wilson-bizonytalanságot (haladó módban a nyers, kalibrálatlan arányt is).

### 5.6 Kockázati eszközök — Pozícióméret-kalkulátor és Stop-loss segéd (`FK-06`)
- **Prioritás:** Must | **Állapot:** Megvalósított (`RiskToolsPage`, `PositionSizing.js`, `PriceLevels.js`, `NormalDistribution.js`)
- **FK-06.1:** A felhasználó közös bemeneti panelen (`RiskInputsPanel`) megadhatja a belépési árat, a tartási időt (`1`, `5` vagy `21` nap) és a napi volatilitás forrását: ha elérhető az élő előrejelző végpont, a 90%-os sávból visszafejtett modell-volatilitás használható (`dailyVolatilityFromBand`), különben kézi előbeállítás (`nyugodt: 1%`, `átlagos: 2%`, `mozgalmas: 3,5%`) vagy tetszőleges érték adható meg. A felület mindig jelzi az aktív forrást.
- **FK-06.2:** A **Pozícióméret-kalkulátor (`PositionSizer`)** két független módszerrel számol, és automatikusan a szigorúbbat (kisebb darabszámot) ajánlja:
  1. *Stop-alapú méretezés:* a stop kiütésekor legfeljebb a tőke megadott hányada (`riskFraction`, 0–20%) vész el.
  2. *Volatilitás-alapú (95% CVaR) méretezés:* a tartási idő legrosszabb 5%-ának várható átlagos vesztesége sem lépi túl a kockázati keretet.
  Tőkeáttételt nem enged (a pozíció legfeljebb a teljes tőke), és figyelmeztet túl szoros stopra (kisebb mint 1 napi mozgás), tőkekorlátra vagy turbulens rezsimre.
- **FK-06.3:** A **Stop-loss segéd (`StopLossHelper` + `PriceLadder`)** driftmentes log-normális modellel és a tükrözési elvvel ($P(\text{érintés}) = 2 \cdot P(\text{záró a szinten túl})$) három kockázati profilt (`szoros: 50%`, `kiegyensúlyozott: 25%`, `tág: 10%` kiütési esély) javasol stop- és célszintekkel, interaktív árlétrát rajzol, értékeli a felhasználó saját árszintjét, és egy kattintással átadja a kiválasztott stop-szintet a pozícióméret-kalkulátornak.

### 5.7 Kezdőbarát réteg, Fogalomtár és Jogi figyelmeztetés (`FK-07`)
- **Prioritás:** Must | **Állapot:** Megvalósított (`UserModeProvider`, `Glossary.js`, `Term`, `ExpertOnly`, `Disclaimer`)
- **FK-07.1:** A felső navigációs sávban bármikor váltható a **KEZDŐ** (`beginner`, alapértelmezett) és **HALADÓ** (`expert`) nézet; a választás a böngésző `localStorage`-ában (`qm.userMode`) perzisztálódik.
- **FK-07.2:** A `Term` komponens köznyelvi magyarázó buborékot jelenít meg 15 kulcsfogalomhoz (volatilitás, előrejelzési sáv, kvantilis, konformális kalibráció, CVaR, VaR, maximális visszaesés, Sharpe-ráta, piaci rezsim, drift, stop-loss, pozícióméret, lefedettség, gyorsjelentés, naiv referencia).
- **FK-07.3:** Az `ExpertOnly` burkoló elrejti a haladó statisztikai részleteket kezdő módban.
- **FK-07.4:** Minden belső oldal alján állandó, egyértelmű „Nem befektetési tanácsadás” figyelmeztetés (`Disclaimer`) jelenik meg.

### 5.8 Valószínűségi előrejelzés — Forecast (`FK-08`)
- **Prioritás:** Should | **Állapot:** Részleges / Felkészített (frontend kész: `ForecastPage`, `ForecastService`, `ForecastBandChart`; backend végpont tervezett: `GET /api/v1/forecasts/{ticker}/latest`)
- **FK-08.1:** A felület megjeleníti a kiválasztott részvény (`NVDA`) 1, 5 és 21 kereskedési napos medián előrejelzését és konformálisan kalibrált 50%-os és 90%-os árfolyamsávjait legyezőgrafikonon (`ForecastBandChart`) és horizont-kártyákon (`HorizonForecastCard`).
- **FK-08.2:** A backend végpont elérhetetlensége esetén az oldal nem omlik össze, hanem strukturált tájékoztatót (`EndpointState`) és drótváz előnézetet (`SkeletonPreview`) jelenít meg újrapróbálási lehetőséggel.

### 5.9 Stratégia-szimuláció — Backtest (`FK-09`)
- **Prioritás:** Should | **Állapot:** Részleges / Felkészített (frontend kész: `BacktestPage`, `BacktestService`, `EquityCurveChart`, `RiskMetricsGrid`; backend végpont tervezett: `GET /api/v1/backtests/latest?sizing=...`)
- **FK-09.1:** A felhasználó válthat a pozícióméretezési stratégiák (`Merton` vs. `Conformal`) között.
- **FK-09.2:** A felület megjeleníti a kockázati mutatókat (éves hozam, Sharpe, Sortino, Calmar, MaxDD, VaR/CVaR 95%) súlyossági színkódolással (`RiskSeverityPolicy`), valamint a stratégia és a benchmark tőkegörbéjét (`EquityCurveChart`).

### 5.10 Élő predikciós napló és Drift-monitor — Ledger (`FK-10`)
- **Prioritás:** Should | **Állapot:** Részleges / Felkészített (frontend kész: `LedgerPage`, `LedgerService`, `LedgerStatusCards`, `LedgerTable`, `DriftCusumChart`; `TrustMeter` már aktív; backend végpont tervezett: `GET /api/v1/ledger/status`)
- **FK-10.1:** Megjeleníti a SHA-256 hash-láncolt élő predikciós napló integritási állapotát (ép / sérült), a realizált sáv-lefedettséget Wilson-intervallummal, a jellemző-driftet (PSI küszöbök: `0.10` figyelendő, `0.25` riasztás), a CUSUM veszteség-drift görbét riasztási küszöbbel és a legutóbbi bejegyzések táblázatát.

### 5.11 Saját kereskedési napló — Trade Journal (`FK-11`)
- **Prioritás:** Should | **Állapot:** Megvalósított (`entities/trade.py`, `sql_trade_repo.py`, `routers/journal.py`, `JournalService`, `features/journal/`, `PositionSizer` átvétel)
- **FK-11.1:** A felhasználó a `/journal` oldalon rögzíthet vételi (`long`) és eladási (`short`) ügyleteket belépési dátummal, árral, mennyiséggel, opcionális stop-loss és célszinttel, valamint megjegyzéssel; az entitás érvényesíti a bemeneti invariánsokat (pozitív ár/mennyiség, stop helyes oldalon, kilépési dátum ≥ belépési dátum). A Kockázati eszközök (`/tools`) pozícióméret-kalkulátorából egy kattintással átemelhetők a paraméterek az új ügylet űrlapjára.
- **FK-11.2:** Az ügyletek helyi SQLite adatbázisban (`storage/db/quantimate.sqlite`) tárolódnak, lezárhatók (`PATCH /api/v1/journal/trades/{id}/close`) és törölhetők (`DELETE /api/v1/journal/trades/{id}`); a rendszer automatikusan számolja a realizált eredményt (USD P/L), százalékos hozamot, induló kockázatot és **R-szorzót** ($\text{P/L} / \text{induló kockázat}$).
- **FK-11.3:** A napló összesítő statisztikát (`GET /api/v1/journal/stats`, `JournalStatsPanel`) készít: nyerési arány, össz-P/L, átlagos R-szorzó, profit factor, stop-loss használati arány, legnagyobb veszteség, valamint **fegyelem-ellenőrzés** (szabályszegés jelzése, ha $R < -1{,}2$, illetve figyelmeztetés, ha az ügyletek több mint felénél hiányzik a stop-loss).

### 5.12 Jövőbeni bővíthetőség (`FK-12`)
- **Prioritás:** Could | **Állapot:** Tervezett (a 3D katalógusban és a mappastruktúrában előkészítve)
- **FK-12.1:** Piaci rezsim-nézet (`HMM` / `Jump` állapotok + cache-elt Gemini hírszentiment).
- **FK-12.2:** Magyarázhatósági (`XAI`: purged MDA és TreeSHAP) nézet.
- **FK-12.3:** Háttérfeladat-kezelés (`jobs` + SSE élő állapotkövetés) hosszú futású számításokhoz.

---

## 6. Nem-funkcionális követelmények

| Azonosító | Kategória | Követelmény | Ellenőrzési mód |
|---|---|---|---|
| **NFK-01** | **Architekturális elszigeteltség** | A `backend/app/` egyetlen modulja sem importálhatja (sem `import`, sem `from ... import`, sem `importlib.import_module` formában) a `quantimate` csomagot. | Automatikus AST őrszem-teszt (`backend/tests/unit/test_no_quantimate_import.py`). |
| **NFK-02** | **Clean Architecture és OOP** | A backend szigorúan 4 rétegre (`domain`, `application`, `infrastructure`, `presentation`) tagolódik; a `domain` réteg keretrendszer-független. A frontend `core/` és `domain/` rétegei tiszta JavaScript modulok React-import nélkül. | Kódreview és unit tesztek (mock/fake repository-kkal). |
| **NFK-03** | **Teljesítmény (API és cache)** | A közzétett kísérletek (`results/`) beolvasása szálbiztos belső cache-sel (`threading.Lock`) történik; az állapotszondák (`IHealthProbe`) nem indíthatnak hálózati hívást, csak lokális fájlrendszert és konfigurációt ellenőriznek. | Integrációs és API válaszidő-ellenőrzés. |
| **NFK-04** | **3D grafikai teljesítmény és mozgáscsökkentés** | A Three.js `NeuralScene` automatikusan csökkenti a `pixelRatio` értéket (2 → 1,25 → 1), ha az átlagos képkockasebesség tartósan 40 FPS alá esik; tiszteletben tartja a `prefers-reduced-motion` beállítást, és oldalváltáskor / lecsatoláskor felszabadítja a WebGL erőforrásokat (`dispose()`). | Böngészős profilozás és `reducedMotion` teszt. |
| **NFK-05** | **Hibatűrés (Graceful Degradation)** | Nem elérhető backend vagy hiányzó végpont esetén a kliens nem omlik össze: `ErrorBoundary` védi a fát, az `EndpointState` egységes hiba-/üres állapotot mutat újrapróbálás gombbal, a `/tools` kockázati kalkulátor pedig teljes mértékben offline is használható. | Manuális hálózat-lekapcsolási teszt + `AppError` hibahierarchia. |
| **NFK-06** | **Egységes hibakezelés és API-szerződés** | A backend minden `DomainError` kivételt egységes `{"error": {"code", "message"}}` JSON szerkezetre és determinisztikus HTTP státuszkódra (`404`, `422`, `503`, `400`) képez le. | `backend/tests/api/test_endpoints.py`. |
| **NFK-07** | **Biztonság és titokvédelem** | API-kulcsok (`GEMINI_API_KEY`, `SEC_CONTACT_EMAIL`), lokális `.env*` fájlok, letöltött piaci adatok (`/data/`), valamint futásidejű tárhely (`/storage/**`) és adatbázisok (`*.db`, `*.sqlite*`) szigorúan ki vannak zárva a verziókezelésből (`.gitignore`). CORS alapértelmezésben csak a helyi frontend originre (`http://localhost:5173`) engedélyezett. | `.gitignore` audit és `Settings` konfiguráció-ellenőrzés. |
| **NFK-08** | **Hozzáférhetőség és használhatóság** | A felület billentyűzettel kezelhető (pl. `Escape` a 3D fókuszból kilépéshez, `aria-pressed`, `aria-label`, `role="status"`, `role="note"` attribútumok), magyar nyelvű köznyelvi magyarázatokkal és reszponzív elrendezéssel. | Billentyűzetes navigáció és ARIA-ellenőrzés. |

---

## 7. Elfogadási kritériumok és követelmény–modul mátrix

### 7.1 Általános elfogadási kritériumok
1. A backend tesztkészlete (`backend/tests/` — unit, integrációs és API tesztek) hiba nélkül lefut, beleértve a `test_no_quantimate_import.py` őrszem-tesztet.
2. A frontend production buildje (`vite build`) hiba nélkül elkészül.
3. A helyi fejlesztői szerverek elindítása után a kezdőoldali `SYSTEMS` panel és a belső oldali API-jelző valós `/api/v1/health` választ jelenít meg.
4. A `/dashboard` oldalon a `test1` és `test2` futások összehasonlítása, a modellválasztási folyamábra és a 3D boosting-erdő betöltődik.
5. A `/ledger` oldalon a Bizalmi mérő (`TrustMeter`) a `/api/v1/experiments/{id}/calibration` alapján megjeleníti a Wilson-intervallumos lefedettséget és a köznyelvi értékelést.
6. A `/tools` oldalon a pozícióméret-kalkulátor és a stop-loss segéd helyes matematikai eredményeket ad és átadja a választott stop-szintet.
7. A kezdő/haladó módváltó működik, megmarad oldalújratöltés után, és minden belső oldalon látható a jogi figyelmeztetés.

### 7.2 Követelmény–modul megfeleltetési mátrix

| Követelmény | Backend modul(ok) | Frontend modul(ok) | Állapot |
|---|---|---|---|
| **FK-01** 3D kezdőoldal & HUD | — (health adatot kap) | `features/landing/`, `shared/scene/`, `SceneProvider` | Megvalósított |
| **FK-02** Rendszerállapot | `health_probes.py`, `check_health.py`, `routers/health.py` | `HealthService`, `useSystemHealth`, `SystemsPanel`, `AppLayout` | Megvalósított |
| **FK-03** V8 vs V8.5 összevetés | `file_experiment_repo.py`, `list_experiments.py`, `compare_experiments.py`, `routers/experiments.py` | `ExperimentService`, `features/dashboard/`, `features/experiments/` | Megvalósított |
| **FK-04** Modellválasztás & 3D erdő | `get_model_selection.py`, `SelectionStats` | `ModelSelection`, `SelectionFlow`, `BoostingForestHero`, `BoostingForest.js` | Megvalósított |
| **FK-05** Bizalmi mérő & Wilson-CI | `get_calibration.py`, `CalibrationStats`, `wilson_interval` | `CalibrationReport`, `TrustPolicy`, `features/trust/` | Megvalósított |
| **FK-06** Kockázati eszközök | — (opcionálisan `ForecastService`) | `PositionSizing.js`, `PriceLevels.js`, `NormalDistribution.js`, `features/tools/` | Megvalósított |
| **FK-07** Kezdőbarát réteg & Jog | — | `UserModeProvider`, `Glossary.js`, `Term`, `ExpertOnly`, `Disclaimer` | Megvalósított |
| **FK-08** Valószínűségi előrejelzés | Tervezett (`/forecasts/{ticker}/latest`) | `ForecastModel`, `ForecastService`, `ForecastBandChart`, `features/forecast/` | Frontend kész |
| **FK-09** Stratégia-szimuláció | Tervezett (`/backtests/latest`) | `BacktestReport`, `BacktestService`, `EquityCurveChart`, `features/backtest/` | Frontend kész |
| **FK-10** Élő napló & Drift | Tervezett (`/ledger/status`) | `LedgerChain`, `LedgerService`, `DriftCusumChart`, `features/ledger/` | Frontend kész |
| **FK-11** Kereskedési napló | `entities/trade.py`, `database.py`, `sql_trade_repo.py`, `manage_journal.py`, `routers/journal.py` | `Trade.js`, `JournalService`, `journalMapper.js`, `features/journal/` | Megvalósított |
| **FK-12** Regimes / XAI / Jobs | Váz előkészítve (`backend/app/...`) | Váz előkészítve (`frontend/src/features/...`, 3D fürtök) | Tervezett |
