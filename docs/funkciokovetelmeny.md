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
