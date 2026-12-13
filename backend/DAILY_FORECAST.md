# Napi előrejelzés (0. szint) — futtatási útmutató

A napi feladat minden lezárt kereskedési nap után előrejelzést készít a következő
(j+1.), valamint az 5. és 21. kereskedési napra, és mindent hash-láncolt naplóba ír
(`storage/ledger/<TICKER>.jsonl`, gitignore alatt). A webes felület (Briefing,
Forecast, Ledger, bizalmi mérő, értesítések) ebből a naplóból olvas.

## Módszer röviden

| Elem | Mit csinál |
|---|---|
| Volatilitás | EWMA (λ = 0.94) az éjszakai log-hozam² + Rogers–Satchell napi varianciáján |
| Ár | **naiv medián** (a mai záró) — a közzétett tesztekben az ármodell nem verte ezt |
| Sávok | a múltbeli normált hozamok (≈3 év) empirikus kvantilisei × σ·√h |
| Kalibráció | az 1 napos 90 / 50 %-os sáv adaptív konformális (ACI, γ = 0.005) igazítással |
| Drift | PSI (normált hozamok) és CUSUM (normált abszolút hiba, riasztás után nullázódik) |

Szivárgásvédelem: a d. napi előrejelzés csak a d. napig lezárt árakat és visszaméréseket
látja (tesztek: `backend/tests/unit/test_daily_workflow.py`).

## Jelölések a naplóban

* `live` — a következő tőzsdenyitás **előtt** készült: ez a valódi, előre rögzített becslés;
* `catchup` — kimaradt nap utólagos pótlása (a cél már megtörténhetett);
* `backfill` — egyszeri visszamenőleges feltöltés.

A bizalmi mérő élő része **csak** a `live` bejegyzésekből számol.

## Parancsok (a `backend/` mappából)

```powershell
# Próba: ideiglenes másolaton fut, a naplót nem módosítja
..\.venv\Scripts\python -m app.infrastructure.workers.daily_job --dry-run

# Első indítás egy év visszamenőleges feltöltéssel (csak üres naplónál hat)
..\.venv\Scripts\python -m app.infrastructure.workers.daily_job --backfill-days 250

# Napi futás (ezt hívja az ütemező) — a kimaradt napokat magától pótolja
..\.venv\Scripts\python -m app.infrastructure.workers.daily_job

# Állapot: lánc, legfrissebb sávok, lefedettség, drift
..\.venv\Scripts\python -m app.infrastructure.workers.ledger_status
```

Napló: `storage/job_logs/daily_ÉÉÉÉ-HH.log`. Egyszerre csak egy futás lehet (`daily.lock`).

## Mikor fusson?

A New York-i zárás után (magyar idő szerint kb. 22:00, nyári időszámítás-eltolódáskor
21:00), és a következő nyitás előtt. Az ütemező 23:00-kor indítja; ha a gép ki volt
kapcsolva, bekapcsoláskor pótol.

## Ütemezés (Windows Feladatütemező)

```powershell
..\.venv\Scripts\python -m app.infrastructure.workers.scheduler               # csak kiírja, mit regisztrálna
..\.venv\Scripts\python -m app.infrastructure.workers.scheduler --register    # regisztrálás
..\.venv\Scripts\python -m app.infrastructure.workers.scheduler --status      # állapot, következő futás
..\.venv\Scripts\python -m app.infrastructure.workers.scheduler --unregister  # törlés
```

* Feladat neve: `QuantiMate napi elorejelzes`; naponta 23:00 + bejelentkezés után 5 perccel.
* A saját felhasználó nevében, korlátozott joggal fut — rendszergazdai jog nem kell.
* `StartWhenAvailable`: kihagyott indítást pótol; `WakeToRun`: alvó gépet felébreszthet
  (ha a Windows energiagazdálkodása engedi az ébresztő időzítőket).
* Minden éles futás után életjel: `storage/job_logs/daily_last_run.json` — a SYSTEMS
  panel „daily scheduler” sora ebből mutatja, mikor futott utoljára és sikeres volt-e
  (30 óránál régebbi életjel: `ON CALL`, sikertelen futás: `OFFLINE`).
* Az életjel tickerenként tárolja az utolsó futást (`tickers` mező); egy kézi, egytickeres
  futás csak a saját bejegyzését frissíti. A SYSTEMS panel minden követett tickert ellenőriz:
  bármelyik hibás futása `OFFLINE`, elmaradása `ON CALL`, és a részlet megnevezi a tickert.
* A „daily forecast” sor tickerenként a napló frissességét és a hash-lánc épségét is nézi —
  sérült lánc mindig `OFFLINE`.

### Ébresztés alvó gépen

A `WakeToRun` csak akkor ébreszt, ha a Windows energiasémája engedi az ébresztő időzítőket.
Lekérdezés (csak olvas):

```powershell
powercfg /query SCHEME_CURRENT 238c9fa8-0aad-41ed-83f4-97be242c8f20 bd3b718a-0680-4d9d-8ab2-e1d2b4ac806d
```

`Current AC … 0x1` = hálózatról ébreszt; `Current DC … 0x0` = akkuról nem. Akkuról ébresztés
(ha mégis kell — táskában melegedhet a gép):

```powershell
powercfg /setdcvalueindex SCHEME_CURRENT 238c9fa8-0aad-41ed-83f4-97be242c8f20 bd3b718a-0680-4d9d-8ab2-e1d2b4ac806d 1
powercfg /setactive SCHEME_CURRENT
```

Ébresztés nélkül sincs adatvesztés: a kihagyott futást a feladat bekapcsoláskor pótolja.

## Telepítés

| Mit futtatsz | Parancs |
|---|---|
| csak a webes API | `python -m pip install -r backend/requirements-web.txt` |
| a napi feladatot is (ütemező) | `python -m pip install -r backend/requirements-daily.txt` |

A napi feladat a kutatási magot (adatletöltés, HMM, LightGBM) és a `python-dotenv`-et is
használja, ezért a „csak web” telepítés mellett elbukna. Az őrteszt
(`tests/unit/test_requirements_coverage.py`) elbukik, ha új import kerül a kódba függőség nélkül,
vagy ha a webes rétegbe nehéz csomag szivárog.

## 1. szint: kiegészítések a legfrissebb előrejelzéshez

Minden futás végén a legfrissebb előrejelzés egy külön, láncba fűzött `enrichment`
bejegyzést kap (a meglévő bejegyzés nem módosul). Bármelyik kiegészítő hibázhat — a
hiba a bejegyzés `errors` mezőjébe kerül, a napi futás ettől nem áll meg.

| Kiegészítés | Forrás | Megjegyzés |
|---|---|---|
| HMM-rezsim | a mag `fit_hmm_scaled` + forward-szűrt valószínűség + `label_regimes` | statisztikai csoport (Turbulens / Emelkedő / Csökkenő tendencia), **nem irányjóslat**; a `fit_hmm` (golden) érintetlen |
| Gyorsjelentés | Yahoo eseménynaptár; tartalékként a SEC 8-K ütemből | a becsült dátum `source = "estimate"` jelölést kap; a SEC-hez a `.env` `SEC_CONTACT_EMAIL` értéke kell |
| LightGBM-σ | a mag `train_gbdt_quantiles`, HAR-jellemzők, `storage/models/<TICKER>_vol_lgbm.*` | hetente újratanul az origóig ismert adaton; csak előre jósol (a visszamenőleges napokra nem); a sávokat **nem** írja felül |

Értékelés: a LightGBM tanításakor a validációs QLIKE az EWMA-éval együtt a metaadatba kerül;
élesben a Ledger oldal (és az állapotparancs) ugyanazokon a lezárult napokon méri a két
becslő QLIKE-veszteségét. Csak akkor érdemes a modellre hagyatkozni, ha élesben is jobb.

`--no-enrich`: csak a 0. szint fut (pl. hálózati gond esetén).

## Ismert korlátok

* A HMM-címke a múltbeli mintázatból képzett csoport — nem mondja meg, merre megy az ár.
* A becsült gyorsjelentés-dátum néhány nappal eltérhet a ténylegestől, amíg a cég ki nem írja.
* Erős emelkedő trend után a hosszú (21 napos) sáv felső széle tág lehet: a z-minta a
  múltbeli emelkedést is tartalmazza.
* Hirtelen esemény (pl. gyorsjelentés) a becsültnél nagyobb mozgást okozhat.

## Több ticker

A követett részvények: `NVDA`, `AMD`, `MSFT` (beállítás: `tickers`, felülírható a
`QM_TICKERS='["NVDA","AMD"]'` környezeti változóval). A napi feladat mindegyiket futtatja;
egy új ticker első felvételekor érdemes visszamenőleg feltölteni:

```powershell
cd backend
..\.venv\Scripts\python -m app.infrastructure.workers.daily_job --ticker AMD --backfill-days 250
```

* A `/api/v1/tickers` végpont a listát és a legfrissebb előrejelzés dátumát adja; a frontend
  fejlécében ebből lehet választani (a választás a böngészőben megmarad).
* Gyorsjelentés-naptár csak NVDA-ra van (a mag rögzített CIK-et használ) — más tickernél
  az összefoglaló egyszerűen nem említ jelentést.
* A közzétett kalibrációs teszt csak NVDA-ra készült; másik tickernél a bizalmi mérő csak a
  saját (visszamenőleges és élő) naplóra támaszkodik, legfeljebb „ÓVATOSAN” szintig.
* A LightGBM-σ tickerenként külön tanul; ha a validáción nem jobb az EWMA-nál (AMD
  2026-12-11-én: 0,427 vs 0,406), a riasztások az EWMA-t használják.

## Riasztások

A napi futás végén a beállított szabályokat a szerver kiértékeli (`/api/v1/alerts/evaluation`),
és a jelzőket az eseménynaplóba írja (`/api/v1/alerts/events`, SQLite `alert_events`) —
szabályonként és naponként legfeljebb egyszer. Hiányzó jelnél az állapot `no_data`, sosem
találgat. A webes háttérfigyelő ugyanezt a kiértékelést kérdezi le 5 percenként.

## Hírkörnyezet

Az előrejelzések és a riasztások után tickerenként (naponta legfeljebb egyszer) a feladat
összegyűjti az elmúlt 7 nap hírcímeit (Yahoo Finance, kulcs nélkül), SEC-bejelentéseit
(EDGAR 8-K / 10-Q / 10-K) és a közelgő gyorsjelentés dátumát (a napló kiegészítéséből),
majd a Gemini magyar nyelvű **kockázati** értékelést ír belőlük: mekkora kilengés várható,
**nem** azt, hogy merre megy az ár. Az előrejelzést nem módosítja.

| Elem | Hol |
|---|---|
| Napló | `storage/news/<TICKER>.jsonl` — külön hash-lánc, a `storage/ledger/` érintetlen |
| Végpontok | `GET /api/v1/news-context/{ticker}`, `GET /api/v1/news-context/{ticker}/history?limit=60` |
| Kell hozzá | `.env`: `GEMINI_API_KEY` (nélküle `no_api_key`: a hírek bekerülnek, értékelés nincs), `SEC_CONTACT_EMAIL` (nélküle nincs SEC-adat) |
| Modell | `gemini-2.5-flash`, felülírható: `QM_NEWS_MODEL` |

* A hírlépés hibája a napi előrejelzést és az életjel `ok` mezőjét nem érinti; az eredménye
  az életjel opcionális `news` mezőjébe kerül, a részletek a futási naplóba.
* Ha a modell válasza hiányos, ismeretlen értéket vagy irányt / javaslatot tartalmaz, az
  értékelés `error` lesz — kitalált, „semleges” érték nincs.
* Kihagyás: `--no-news`. A `--dry-run` a hírlépést sem futtatja.

## Frontend-tesztek

```powershell
cd frontend
npm test
```

Vitest, böngésző nélkül: kockázati matematika, bizalmi szabály, narratíva őszintesége,
HTTP-kliens hibakezelése és a mapperek a backend valós válaszformátumával.
