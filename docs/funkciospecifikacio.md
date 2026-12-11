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
