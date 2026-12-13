# Változásnapló

A formátum a [Keep a Changelog](https://keepachangelog.com/hu/1.1.0/) ajánlását követi,
a verziózás [szemantikus](https://semver.org/lang/hu/).

## [Kiadatlan]

### Hírkörnyezet (felület)
- Új **Hírkörnyezet-panel** a Briefing oldalon (`features/newscontext`): napi kockázati szint
  (Alacsony / Szokásos / Emelkedett / Magas), hangnem, összefoglaló és sávra vonatkozó hatás,
  közelgő gyorsjelentés, kiemelt hírek/SEC 8-K forráslistája és állandó „A modell ezeket a híreket
  nem látta” figyelmeztetés — kizárólag kockázatról és kilengésről, irányjóslat nélkül.
- Kezdő és haladó nézet szétválasztása: kezdő módban jelvény, sáv-hatás és figyelmeztetés;
  haladó módban teljes hírlista és 60 napos előzmény-sáv (`/history`) is látható.
- Kompakt, lenyitható hírkörnyezet-jelvény a Forecast oldalon a sávok mellett, közvetlen
  ugrással a Briefing panelre.
- Új fogalomtár-bejegyzések (`Hírkörnyezet`, `8-K bejelentés`, `Kilengés`), valamint
  rétegzett domain modell, Strategy-szabályok, mapper, service és Vitest tesztek.

### Hang
- Bővített hangrendszer (alapból továbbra is kikapcsolva): közös hangerő-csúszka és
  külön kapcsolható hangcsoportok a Vizuál menüben (felület, jelzések, háttér, felolvasás).
- Új eseményhangok: mentés és hiba a naplóban és a riasztási szabályoknál, visszatérés a
  kezdőoldalra, ticker- és nézetváltás.
- Hangjelzés, ha elkészült az új napi előrejelzés, illetve ha megváltozott a rögzített rezsim
  (a nyitott ablak ötpercenként frissíti az összefoglalót).
- Háttér-ambient: halk, szintetizált zúgás, amely a 3D háttérrel együtt a piaci hangulatot
  követi (alapból kikapcsolva).
- Riasztás-felolvasás: a friss riasztásokat a böngésző beépített beszédszintézise magyarul
  felolvassa (alapból kikapcsolva; magyar hang nélkül a rendszer alapértelmezett hangja szól).
- Minden hang a böngészőben készül (WebAudio, Web Speech): hangfájl és új csomag nélkül.

## [1.0.0] — 2026-12-12

Az első nyilvános kiadás: Windows-telepítő, Python és Node nélkül futtatható.

### Napi előrejelzés
- Napi kockázati és sáv-előrejelzés 1, 5 és 21 kereskedési napra (NVDA, AMD, MSFT).
- 90 %-os és 50 %-os ártartomány EWMA-volatilitásból, empirikus kvantilisekkel és
  adaptív konformális (ACI) kalibrációval; irányt nem jósol.
- Hash-láncolt, utólag nem módosítható előrejelzési napló, élő és visszamenőleges
  lefedettség-méréssel (Wilson-intervallum), PSI- és CUSUM-drift-figyeléssel.
- Kiegészítések: HMM-rezsim (statisztikai csoport, nem irányjóslat), gyorsjelentés-dátum
  (NVDA; kiírt vagy becsült), LightGBM-alapú volatilitás-becslés validációval.
- Ütemezett esti futás a Windows Feladatütemezőjével, a kimaradt napok pótlásával.

### Felület
- Napi összefoglaló köznyelven, bizalmi mérővel („Mennyire bízhatok most a modellben?”).
- Előrejelzés-, napló- (Ledger), kísérlet- és backtest-oldalak; kezdő és haladó nézet.
- Kockázati eszközök: pozícióméret, stop-loss segéd, érintési valószínűségek.
- Kereskedési napló és értesítési szabályok szerveroldali kiértékeléssel.
- Tickerválasztó a fejlécben; rendszerállapot-panel tickerenkénti figyeléssel.

### Ismert korlátok
- Csak 64 bites Windows 10/11; a telepítő nincs digitálisan aláírva (SmartScreen-figyelmeztetés).
- A gyorsjelentés-naptár csak az NVDA-t ismeri; a közzétett kalibrációs teszt csak NVDA-ra készült.
- Az élő lefedettséghez néhány hét napi futás kell; addig csak visszamenőleges mérés látszik.
- A piaci adatok a szolgáltatóktól (Yahoo, SEC) érkeznek; ezek változása a napi futást akaszthatja.

[1.0.0]: https://github.com/cszmdMt/QuantiMate-/releases/tag/v1.0.0
