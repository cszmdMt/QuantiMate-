## QuantiMate 1.1.0 — Hírkörnyezet és bővített hangrendszer

Napi kockázati és ártartomány-előrejelzés (NVDA, AMD, MSFT) helyi webes felülettel,
hash-láncolt, utólag nem módosítható előrejelzési naplóval. **Irányt nem jósol, és nem
befektetési tanácsadás.**

### Újdonságok

**Hírkörnyezet**
- Új Hírkörnyezet-panel a Briefing oldalon: napi kockázati szint (Alacsony / Szokásos /
  Emelkedett / Magas), hangnem, összefoglaló, a sávra vonatkozó hatás, közelgő gyorsjelentés,
  kiemelt hírek és SEC-bejelentések (8-K, 10-Q, 10-K) — kizárólag kockázatról és kilengésről,
  irányjóslat nélkül, állandó „A modell ezeket a híreket nem látta” figyelmeztetéssel.
- Kezdő módban jelvény és sáv-hatás; haladó módban teljes hírlista és 60 napos előzmény-sáv.
- Kompakt hírkörnyezet-jelvény a Forecast oldalon, közvetlen ugrással a Briefing panelre.
- A napi futás végén tickerenkénti értékelés (Yahoo Finance hírcímek, SEC EDGAR, gyorsjelentés
  dátuma) a Gemini modellel; külön, hash-láncolt hírnapló. Gemini-kulcs nélkül nincs modellhívás,
  a hírek és események ettől még megjelennek. A hírlépés hibája nem akasztja meg az előrejelzést.
- Új „news context” sor a rendszerállapot-panelen.

**Hang** (alapból kikapcsolva)
- Közös hangerő-csúszka és külön kapcsolható hangcsoportok a Vizuál menüben.
- Új eseményhangok (mentés, hiba, nézet- és tickerváltás), jelzés új napi előrejelzésnél és
  rezsimváltásnál, halk háttér-ambient, valamint a friss riasztások magyar felolvasása.

A teljes lista: `CHANGELOG.md` (a programmappában is).

### Telepítés / frissítés (Windows 10/11, 64 bit)

1. Töltsd le a `QuantiMate-Setup-1.1.0.exe` fájlt az alábbi *Assets* részből.
2. Indítsd el. A telepítő **nincs digitálisan aláírva**, ezért a Windows SmartScreen
   figyelmeztethet: *További információ → Futtatás mindenképp*.
3. Ha az 1.0.0 már telepítve van, a telepítő a helyére frissít; az adataid
   (`%LOCALAPPDATA%\QuantiMate`) megmaradnak. Rendszergazdai jog nem kell.
4. A hírkörnyezet modell-értékeléséhez Gemini API-kulcs kell (`GEMINI_API_KEY` a
   `%LOCALAPPDATA%\QuantiMate\.env` fájlban); nélküle a panel a híreket értékelés nélkül mutatja.

### Ismert korlátok

- Csak Windows (64 bit); a telepítő nagy, mert a kutatási mag a TensorFlow-t is használja.
- A gyorsjelentés-naptár csak NVDA-ra; a közzétett kalibrációs teszt csak NVDA-ra készült.
- Az élő lefedettséghez néhány hét napi futás kell.
- A napi futás csak bekapcsolt gépen történik; kimaradás esetén a következő indításkor pótol.

### Licenc

A program ingyenesen használható **személyes, oktatási és nem kereskedelmi kutatási célra**.
A továbbterjesztés, módosítás és kereskedelmi használat nem megengedett. Részletek: `LICENSE`.
A mellékelt külső komponensek licencei: `THIRD_PARTY_NOTICES.txt` (a programmappában).
