# QuantiMate — Funkcionális specifikáció

**Projekt:** QuantiMate Webalkalmazás (`quantimate v8.5.0` kutatási magra épülő webes elemző- és kockázatkezelő felület)  
**Dokumentum típusa:** Funkcionális specifikáció (`docs/funkciospecifikacio.md`)  
**Verzió:** 1.0  

---

## 1. A rendszer célja és felhasználói szemlélete

A **QuantiMate** egy valószínűségi piaci intelligencia és kockázatkezelő webalkalmazás, amelynek filozófiája a **kockázat és a bizonytalanság őszinte kommunikációja**:
- nem ígér biztos árfolyamirányt, hanem **kalibrált előrejelzési sávokat** (50% és 90%) és azok múltbeli, statisztikailag ellenőrzött találati arányát mutatja meg;
- közvetlenül használható **kockázati eszközöket** (pozícióméret-kalkulátor, stop-loss segéd) és **saját kereskedési naplót** ad a felhasználó kezébe, hogy egy ügylet lehetséges vesztesége előre mérhető és utólag is visszakövethető legyen;
- egységes élményben ötvözi a tudományos transzparenciát (V8 vs. V8.5 ismételt walk-forward kísérletek, LightGBM modellválasztási folyamábra, Wilson-konfidenciaintervallum) a kezdők számára is érthető nyelvezettel.

---

## 2. Általános felületi és használati elvek

### 2.1 Kezdő és Haladó nézet (`KEZDŐ` / `HALADÓ`)
A belső oldalak felső sávjában található kapcsolóval (`UserModeProvider`) a felhasználó bármikor válthat a két nézet között; a választás a böngészőben (`localStorage: qm.userMode`) mentésre kerül:
- **KEZDŐ mód (alapértelmezett):** elrejti a túlzottan technikai másodlagos mutatókat (`ExpertOnly`), előtérbe helyezi a köznyelvi összefoglalókat, és minden szakkifejezésnél (`Term` aláhúzott címke) kattintható/rámutatható magyarázó buborékot kínál.
- **HALADÓ mód:** megjeleníti az összes részletes statisztikai adatot (pl. kalibrálatlan `nyers` 90%-os lefedettség a `TrustMeter` sorain, részletes metrikák).

### 2.2 Állandó 3D vizuális háttér és fürt-visszajelzés
A teljes alkalmazás mögött egyetlen, megszakítás nélkül futó WebGL (Three.js) 3D neurális háló (`SceneProvider` + `RootLayout`) él:
- a **kezdőoldalon (`/`)** `landing` módban, teljes interaktivitással (forgatás, fürtre kattintás, parancssáv, impulzuszápor);
- a **belső oldalakon** `ambient` módban, finoman tompított, üvegszerű (`backdrop-filter`) panelek mögött, ahol a kamera az aktuális oldalhoz tartozó modul-fürt köré úszik;
- ha egy belső oldal végpontja még nem ad vissza élő adatot, a hozzá tartozó 3D fürt fényereje lecsökken (*szunnyadó állapot*), így a háttér is őszintén tükrözi a rendszer valós állapotát.

### 2.3 Felső navigációs keret és állandó jogi figyelmeztetés
Minden belső oldal közös keretben (`AppLayout`) jelenik meg:
- **Bal oldal:** `QUANTIMATE` márkanév (visszavisz a `/` 3D kezdőoldalra).
- **Közép:** Fő navigáció színkódolt modul-fülekkel: `EXPERIMENTS`, `FORECAST`, `BACKTEST`, `LEDGER`, `RISK TOOLS`, `JOURNAL`.
- **Jobb oldal:** `KEZDŐ / HALADÓ` módváltó és élő API-állapotjelző (`LINKING`, `API ONLINE`, `API OFFLINE`).
- **Lábléc:** Minden belső oldalon állandó figyelmeztetés (`Disclaimer`): *„Nem befektetési tanácsadás. A QuantiMate statisztikai becsléseket és kockázati kereteket mutat; a döntés és annak felelőssége a tiéd.”*

---

## 3. Alkalmazástérkép és útvonalak

```mermaid
flowchart LR
    L["/ Kezdőoldal (3D HUD)"] -->|Kezdés gomb / start parancs| D["/dashboard EXPERIMENTS"]
    D <--> F["/forecast FORECAST"]
    D <--> B["/backtest BACKTEST"]
    D <--> G["/ledger LEDGER & BIZALMI MÉRŐ"]
    D <--> T["/tools RISK TOOLS"]
    D <--> J["/journal JOURNAL"]
    T -->|Ügylet átvétele 1 kattintással| J
    F -.->|90% sáv → napi volatilitás| T
```

| Útvonal | Menüpont | Elsődleges szerep | Adatforrás |
|---|---|---|---|
| `/` | *(Kezdőoldal)* | Interaktív 3D neurális háló, parancssáv, valós `SYSTEMS` állapotpanel | `GET /api/v1/health` |
| `/dashboard` | `EXPERIMENTS` | Közzétett V8 vs. V8.5 kísérletek, 3D Boosting-erdő, modellválasztási folyamábra | `GET /api/v1/experiments*` |
| `/forecast` | `FORECAST` | 1 / 5 / 21 napos NVDA medián + 50/90% konformális sáv legyezőgrafikon | `GET /api/v1/forecasts/{ticker}/latest` *(előkészített)* |
| `/backtest` | `BACKTEST` | Merton vs. Conformal pozícióméretezés, kockázati riport és tőkegörbe | `GET /api/v1/backtests/latest?sizing=...` *(előkészített)* |
| `/ledger` | `LEDGER` | **Bizalmi mérő** (Wilson-CI kalibráció) + SHA-256 élő napló és PSI/CUSUM drift-monitor | `GET /api/v1/experiments/{id}/calibration` + `/api/v1/ledger/status` |
| `/tools` | `RISK TOOLS` | Pozícióméret-kalkulátor (stop + CVaR 95%) és Stop-loss segéd árlétrával | Helyi számítás (+ opcionális `ForecastService`) |
| `/journal` | `JOURNAL` | Saját kereskedési napló: ügyletrögzítés, lezárás, törlés, P/L, R-szorzó, fegyelem-statisztika | `/api/v1/journal/trades`, `/api/v1/journal/stats` |

---

## 4. Képernyők és funkcionális működés

### 4.1 Kezdőoldal — 3D Neurális Háló és HUD (`/`)
- **Cél:** Vizuális belépőpont a rendszerbe, amely azonnal megmutatja a QuantiMate 7 modulját és a háttérszolgáltatások valós üzemállapotát.
- **Képernyőelemek:**
  - **7 neurális fürt címkével (`ClusterLabels`):** `EXPERIMENTS`, `FORECAST`, `BACKTEST`, `LEDGER`, `MARKET DATA`, `EXPLAIN`, `REGIMES` — a 3D térben vetített, mélységfüggő átlátszóságú címkékkel.
  - **Központi `Kezdés` gomb (`StartButton`):** a központi maghoz rögzített gomb; fölé húzva a mag felizzik (`setCoreAttention`), kattintáskor teljes szinaptikus impulzuszápor után a kamera folyamatos átrepüléssel az `EXPERIMENTS` fürthöz navigál, majd megjelenik a `/dashboard`.
  - **`SYSTEMS` állapotpanel (`SystemsPanel`):** a `GET /api/v1/health` végpont élő válasza alapján listázza a 7 komponenst (`live` / `on_call` / `offline`) és azok részleteit (pl. `v8.5.0`, `2 runs`, `writable`).
  - **Állapotsor (`StatusPill`):** aktuális tevékenységi állapot (`idle` / `processing` / `launching`) és élő óra (`useClock`).
  - **Parancssáv (`CommandBar`):** szabad szöveges bevitel. Ha kulcsszó illeszkedik egy vagy több modulra (pl. *„volatilitás”*, *„backtest”*, *„drift”*, *„v8”*), impulzuszáport küld a megfelelő fürtöknek és visszajelzést ír ki (`"..." → routed to ...`). Az indító parancsok (`start`, `kezd`, `kezdés`, `launch`, `indít`) elindítják a dashboard megnyitását.
  - **HUD vezérlők (`HudControls`):** HUD elrejtése/megjelenítése, 3D animáció szüneteltetése, nézet visszaállítása (billentyűzetről: `Escape`).

### 4.2 Kísérletek és Modellválasztás — EXPERIMENTS (`/dashboard`)
- **Cél:** A kutatásban közzétett, ismételt walk-forward futások (`results/test1`, `results/test2`) áttekinthető, interaktív összehasonlítása (`V8` vs. `V8.5` vs. naiv referencia).
- **Képernyőelemek és működés:**
  - **Futásválasztó fejléc:** gombok minden felderített kísérleti futáshoz (`test1`, `test2`).
  - **3D Boosting-erdő hero-sáv (`BoostingForestHero`):** a `/experiments/{id}/selection` valós medián LightGBM fa-számaiból 3D fa-ligeteket rajzol sávonként a háttérvászonra szemből komponált, enyhén ringatózó nézettel.
  - **Összesítő eredménytábla (`ExperimentScoreboard`):** gyors áttekintés arról, hány sávban ért el alacsonyabb veszteséget a `V8` vagy `V8.5`, milyen arányban verték a naiv referenciát.
  - **Modellválasztási folyamábra (`SelectionFlow`):** animált impulzusokkal vizualizálja, hogy az egyedi futásokban mely jellemzőcsoportok (`arms`) hogyan áramlanak az egyes sávokon (`price_h01..h21`, `volatility_h01..h21`) át a választott LightGBM fa-számokhoz vagy a fa nélküli (naiv) ághoz.
  - **Sávösszevető kártyák (`BandComparisonCard` + `PairLossChart`):** minden `célváltozó × horizont` sávra külön kártya átlagos veszteséggel (pinball / QLIKE), referencia elleni relatív javulással, győzelmi/döntetlen aránnyal, iránytalálati aránnyal és dátumpáronkénti interaktív veszteséggrafikonnal (átfedő verzióvonalak láthatóságával és szaggatott referencia-vonallal).
  - **Módszertani lábjegyzet:** emlékezteti a felhasználót a minta méretére (`dátumpár × seed`) és arra, hogy a `lower` jelzés leíró jellegű, nem statisztikai szignifikanciateszt.

### 4.3 Valószínűségi előrejelzés — FORECAST (`/forecast`)
- **Cél:** Az `NVDA` 1, 5 és 21 kereskedési napos várható ársávjainak bemutatása.
- **Képernyőelemek:**
  - **Legyezőgrafikon (`ForecastBandChart`):** a medián előrejelzés és az egymásba ágyazott, konformálisan kalibrált 50%-os és 90%-os sávok időhorizont mentén.
  - **Horizont-kártyák (`HorizonForecastCard`):** `+1D`, `+5D`, `+21D` bontásban a medián ár/hozam és a sávhatárok.
  - **Üres / nem elérhető állapot:** amíg a backend előrejelző adaptere nem aktív, az `EndpointState` megjeleníti a várt végpontot (`/api/v1/forecasts/NVDA/latest`), magyarázó szöveget, újrapróbálás gombot és strukturált `SkeletonPreview` drótvázat; a 3D `FORECAST` fürt eközben szunnyadó fényerőre vált.

### 4.4 Stratégia-szimuláció — BACKTEST (`/backtest`)
- **Cél:** A pozícióméretezési stratégiák (`Merton` vs. `Conformal`) összehasonlítása kockázat- és hozammutatók mentén.
- **Képernyőelemek:**
  - **Stratégiaváltó gombok:** `Merton` (fél-Merton frakció) és `Conformal` (sávszélesség-alapú méretezés).
  - **Kockázati mutatórács (`RiskMetricsGrid`):** éves hozam, Sharpe, Sortino, Calmar, MaxDD, CVaR 95% — a `RiskSeverityPolicy` alapján `ok` / `watch` / `alert` színkódolással.
  - **Tőkegörbe (`EquityCurveChart`):** a stratégia és a benchmark összehasonlító tőkegörbéje az adott időszakra.
  - **Üres / nem elérhető állapot:** végpont hiányában `EndpointState` + `SkeletonPreview` (`/api/v1/backtests/latest?sizing=...`).

### 4.5 Élő napló és Bizalmi mérő — LEDGER (`/ledger`)
- **Cél:** Egyetlen helyen választ adni a *„Mennyire bízhatok most a modellben?”* kérdésre, összekötve a múltbeli kalibrációt és az élő predikciós naplót.
- **Képernyőelemek:**
  - **Bizalmi mérő (`TrustMeter`) — már aktív a közzétett kalibrációból:**
    - Félköríves mutató (`Gauge`) négy szinttel: `MEGBÍZHATÓ`, `ÓVATOSAN`, `NE HAGYATKOZZ RÁ`, `NINCS ELÉG ADAT`.
    - Köznyelvi, pontokba szedett magyar nyelvű indoklás (pl. hány horizonton tartotta a 90%-os sáv a vállalt arányt, mekkora a független dátumpár-minta, van-e élő ellenőrzés).
    - Horizontonkénti lefedettségi sávok (`1 nap`, `5 nap`, `21 nap`) a 90%-os fehér célvonallal, a tényleges találati aránnyal és a 95%-os Wilson-bizonytalansági tartománnyal (haladó módban a kalibrálatlan `nyers` aránnyal együtt).
  - **Élő napló blokk (`LedgerStatusCards`, `DriftCusumChart`, `LedgerTable`):**
    - SHA-256 hash-lánc épsége (`intact` / `broken`), élő 85%-os sávlefedettség Wilson-CI-vel, jellemző-drift (PSI) mutató.
    - CUSUM veszteség-drift grafikon riasztási küszöbbel és riasztási ponttal.
    - Legutóbbi naplóbejegyzések táblázata (időbélyeg, rövidített hash, előrejelzés). Ha a `/api/v1/ledger/status` még nem aktív, az élő blokk helyén `EndpointState` + `SkeletonPreview` jelenik meg, míg a fenti `TrustMeter` ettől függetlenül működik.

### 4.6 Kockázati eszközök — RISK TOOLS (`/tools`)
- **Cél:** Azonnali, böngészőben futó kockázatkezelési támogatás konkrét ügyletek megtervezéséhez (élő előrejelző végpont nélkül is teljes értékűen használható).
- **Képernyőelemek:**
  - **Közös bemeneti panel (`RiskInputsPanel`):** belépési ár, tartási idő (`1`, `5`, `21` nap) és volatilitás-forrás választó. Ha a `/api/v1/forecasts/NVDA/latest` elérhető, felajánlja a modell 90%-os sávjából visszafejtett napi volatilitást; ellenkező esetben kézi előbeállítás (`nyugodt 1%`, `átlagos 2%`, `mozgalmas 3,5%`) vagy saját szám adható meg.
  - **Pozícióméret-kalkulátor (`PositionSizer`):** tőke, kockázati keret (0–20%), opcionális stop-loss és rezsim-szorzó alapján kiszámolja a stop-alapú és a CVaR 95%-alapú darabszámot, kiemeli a szigorúbb ajánlást, figyelmeztetéseket jelenít meg (pl. tőkekorlát, túl közeli stop, 0 darab), és **egy kattintással átadja a tervezett ügyletet a `/journal` oldalra**.
  - **Stop-loss segéd (`StopLossHelper` + `PriceLadder`):** három profilkártya (`szoros 50%`, `kiegyensúlyozott 25%`, `tág 10%` kiütési esély) javasolt stop- és célszinttel, vizuális árlétrával, saját árszint érintési esélyének kiértékelésével, valamint egy kattintásos átvétellel a pozícióméret-kalkulátorba.

### 4.7 Kereskedési napló — JOURNAL (`/journal`)
- **Cél:** A felhasználó saját ügyleteinek és kockázatkezelési fegyelmének rögzítése és utólagos kiértékelése helyi SQLite tárolással.
- **Képernyőelemek:**
  - **Összesítő és tanulságok panel (`JournalStatsPanel`):** összes / nyitott / lezárt ügyletszám, nyerési arány, összesített P/L (USD), átlagos R-szorzó, profit factor, stop-loss használati arány, legnagyobb veszteség, szabályszegések száma és szöveges fegyelmi visszajelzések.
  - **Új ügylet űrlap (`TradeForm`):** ticker, irány (`long` / `short`), belépési dátum, belépési ár, mennyiség, opcionális stop-loss és célszint, megjegyzés. A `/tools` oldalról érkezve automatikusan előtölti a kalkulált értékeket.
  - **Ügyletlista (`TradeTable`):** az összes rögzített ügylet legfrissebbel elöl, nyitott ügyleteknél beépített lezárási lehetőséggel (kilépési dátum + ár → `PATCH /api/v1/journal/trades/{id}/close`), realizált P/L, hozam % és R-szorzó kijelzéssel, valamint törlés funkcióval (`DELETE`).

---

## 5. Kulcs felhasználói forgatókönyvek (Use Case folyamatok)

### UC-01: Rendszer indítása és állapotellenőrzés
1. A felhasználó megnyitja a `/` kezdőoldalt.
2. A kliens betölti a 3D neurális hálót (`NeuralScene`) és meghívja a `GET /api/v1/health` végpontot.
3. A `SYSTEMS` panelen megjelenik a 7 komponens valós állapota (`live` / `on_call` / `offline`).
4. A felhasználó megnyomja a **Kezdés** gombot (vagy beírja a parancssávba: `kezdés` / `start`).
5. A kamera végigrepül a 3D térben az `EXPERIMENTS` fürthöz, és a felület átvált a `/dashboard` oldalra.

### UC-02: V8 vs. V8.5 kísérletek és modellválasztás vizsgálata
1. A felhasználó a `/dashboard` oldalon kiválasztja a `test2` kísérleti futást.
2. A rendszer párhuzamosan lekéri a `/comparison` és `/selection` végpontokat.
3. Megjelenik a 3D Boosting-erdő, az összesítő tábla, a jellemzőcsoport → sáv → LightGBM-fa folyamábra és a 6 sáv (`price` / `volatility` × `1` / `5` / `21` nap) részletes kártyája.
4. A felhasználó összehasonlítja a verziók átlagos veszteségét és dátumpáronkénti görbéjét a szaggatott naiv referenciával.

### UC-03: Modell megbízhatóságának ellenőrzése (Bizalmi mérő)
1. A felhasználó a `LEDGER` (`/ledger`) menüpontra kattint.
2. A `useTrust` hook lekéri a legfrissebb kísérlet kalibrációs riportját (`GET /api/v1/experiments/{id}/calibration`) és az élő napló állapotát (`GET /api/v1/ledger/status`).
3. A `TrustPolicy.assessTrust()` kiértékeli a 90%-os sávok Wilson-intervallumait és (ha elérhető) az élő hash-láncot, lefedettséget és PSI/CUSUM driftet.
4. A `TrustMeter` félköríves mutatón megjeleníti az ítéletet és a köznyelvi indoklást.

### UC-04: Ügylet kockázatának megtervezése és rögzítése a naplóba
1. A felhasználó a `RISK TOOLS` (`/tools`) oldalon megadja a belépési árat (pl. `130`), kiválasztja az `5` napos tartási időt és a napi volatilitást (modell-alapú vagy kézi előbeállítás).
2. A **Stop-loss segédben** kiválasztja a *kiegyensúlyozott (25%)* profilt, megnézi az árlétrát és a kiütési esélyt, majd egy kattintással átveszi a stop-szintet a kalkulátorba.
3. A **Pozícióméret-kalkulátor** megadja a stop- és CVaR-alapú darabszámok közül a szigorúbbat és az esetleges figyelmeztetéseket.
4. A felhasználó a kalkulátor **Naplóba rögzítés** gombjával átlép a `/journal` oldalra, ahol az űrlap előtöltve várja; mentéskor `POST /api/v1/journal/trades` rögzíti az ügyletet SQLite-ba.

### UC-05: Nyitott ügylet lezárása és kereskedési fegyelem kiértékelése
1. A felhasználó a `/journal` oldalon a nyitott ügylet sorában megadja a kilépési dátumot és árat.
2. A kliens meghívja a `PATCH /api/v1/journal/trades/{id}/close` végpontot.
3. A backend kiszámítja a realizált P/L-t, százalékos hozamot és R-szorzót, frissíti a SQLite adatbázist, majd a felület újratölti a statisztikákat (`GET /api/v1/journal/stats`), beleértve az esetleges szabályszegési figyelmeztetéseket.

### UC-06: Szakkifejezés megértése kezdő módban
1. Kezdő módban (`KEZDŐ` aktív) a felhasználó egy kiemelt szakkifejezésre (`Term`, pl. *CVaR*, *Konformális kalibráció*, *Drift*) mutat vagy kattint.
2. Megjelenik a `Glossary.js`-ből vett rövid és részletes köznyelvi magyarázat. Haladó részletekhez a felső sávban átválthat `HALADÓ` módra.

---

## 6. Üzleti és matematikai szabályok összefoglalása

| Modul | Szabály / Képlet | Részletezés |
|---|---|---|
| **Wilson 95%-os CI** (`experiment.py`) | $\text{CI}_{95\%}(k, n),\; z = 1{,}959964$ | Dátumpáronkénti átlagolt találatokon (független megfigyelések); `honest = ci_low <= nominal <= ci_high`. |
| **Bizalmi ítélet** (`TrustPolicy.js`) | `high` / `medium` / `low` / `unknown` | Minden horizont `honest` → `high`; eltérés esetén `medium`; élő napló hiányában max. `medium`; sérült hash-lánc, eltérő élő lefedettség, `PSI > 0,25` vagy CUSUM-riasztás → `low`. |
| **Pozícióméretezés** (`PositionSizing.js`) | $\min(\text{Stop-alapú},\; \text{CVaR}_{95\%}\text{-alapú})$ | $\text{CVaR}_{95\%} = \sigma\sqrt{h}\cdot \varphi(z_{0,95})/0{,}05 \approx 2{,}063\,\sigma\sqrt{h}$; tőkeáttétel tiltva ($\text{pozíció} \le \text{tőke}$); `riskFraction` $\in (0, 20\%]$. |
| **Érintési esély** (`PriceLevels.js`) | $P(\text{érintés}) = \min(1,\, 2 \cdot P(\text{záró a szinten túl}))$ | Driftmentes log-normális modell tükrözési elvvel; profilok: `szoros` (50%), `kiegyensúlyozott` (25%), `tág` (10%). |
| **Kockázati súlyosság** (`RiskSeverityPolicy.js`) | `ok` / `watch` / `alert` | PSI: `<0,10` ok, `0,10–0,25` watch, `>0,25` alert. MaxDD: `≤-20%` watch, `≤-35%` alert. Sharpe: `<0` alert, `<0,5` watch. |
| **Kereskedési napló** (`trade.py`) | $R = \frac{\text{P/L}}{|\text{belépő} - \text{stop}| \cdot Q}$ | Validáció: `entry_price > 0`, `quantity > 0`, stop vételnél belépő alatt / shortnál fölötte, `exit_date >= entry_date`. Szabályszegés: $R < -1{,}2$. |

---

## 7. Hibakezelés, üres állapotok és fogalomtár

### 7.1 Hibakezelési elvek
- **Backend validációs és domain hibák:** egységes `{"error": {"code", "message"}}` JSON válasz (`404` hiányzó erőforrás, `422` hibás bemenet/invariáns, `503` nem elérhető adatforrás).
- **Kliensoldali hibahierarchia:** `HttpClient` → `AppError` (`ApiError`, `NetworkError`, `TimeoutError`), UI szinten `ErrorBoundary` és komponens-szintű `EndpointState` újrapróbálási gombbal.
- **Hiányzó vagy még fejlesztés alatt álló végpontok:** a `/forecast`, `/backtest` és a `/ledger` élő blokkja átlátható magyar nyelvű tájékoztatót és elrendezés-előnézetet (`SkeletonPreview`) mutat, miközben a többi oldal (pl. `/dashboard`, `/tools`, `/journal`, `TrustMeter`) zavartalanul működik.

### 7.2 Beépített fogalomtár (`Glossary.js`)
A rendszer 15 alapfogalomhoz biztosít azonnali köznyelvi magyarázatot a `Term` komponensen keresztül:
*Volatilitás, Előrejelzési sáv, Kvantilis, Konformális kalibráció, CVaR (95%), VaR (95%), Maximális visszaesés, Sharpe-ráta, Piaci rezsim, Drift, Stop-loss, Pozícióméret, Lefedettség, Gyorsjelentés, Naiv referencia.*
