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

## Ismert korlátok (0. szint)

* Rezsimet és gyorsjelentés-naptárt még nem becsül (1. szint).
* Erős emelkedő trend után a hosszú (21 napos) sáv felső széle tág lehet: a z-minta a
  múltbeli emelkedést is tartalmazza.
* Hirtelen esemény (pl. gyorsjelentés) a becsültnél nagyobb mozgást okozhat.
