## QuantiMate 1.0.0 — első nyilvános kiadás

Napi kockázati és ártartomány-előrejelzés (NVDA, AMD, MSFT) helyi webes felülettel,
hash-láncolt, utólag nem módosítható előrejelzési naplóval. **Irányt nem jósol, és nem
befektetési tanácsadás.**

### Telepítés (Windows 10/11, 64 bit)

1. Töltsd le a `QuantiMate-Setup-1.0.0.exe` fájlt az alábbi *Assets* részből.
2. Indítsd el. A telepítő **nincs digitálisan aláírva**, ezért a Windows SmartScreen
   figyelmeztethet: *További információ → Futtatás mindenképp*.
3. Fogadd el a licencet. Rendszergazdai jog nem kell; a program a saját felhasználói
   profilodba települ.
4. Az első indításkor egy rövid konzolos beállítás jön:
   - opcionális SEC kapcsolati e-mail (a gyorsjelentés-becsléshez; csak a gépeden tárolódik),
   - esti napi futás a Feladatütemezőben (ajánlott),
   - visszamenőleges napló-feltöltés (250 nap, tickerenként pár perc, internet kell).
5. Ezután a felület a böngésződben nyílik meg (`http://127.0.0.1:8765`). A konzolablak
   bezárása leállítja a programot; az esti napi futás ettől függetlenül lefut.

Python, Node vagy más előfeltétel nem kell. Internet a piaci adatok letöltéséhez szükséges.

### Mit tud

- 90 %-os és 50 %-os ártartomány 1, 5 és 21 kereskedési napra, kalibrált sávokkal.
- Élő és visszamenőleges lefedettség-mérés, drift-figyelés (PSI, CUSUM), bizalmi mérő.
- HMM-rezsim, gyorsjelentés-dátum (NVDA), LightGBM-alapú volatilitás-becslés.
- Kockázati eszközök (pozícióméret, stop-loss), kereskedési napló, értesítési szabályok.

### Adatok és eltávolítás

Az adataid (napló, modellek, beállítások) helye: `%LOCALAPPDATA%\QuantiMate`. Az eltávolító
a programot és az ütemezett feladatot törli, az adataidat megtartja.

### Ismert korlátok

- Csak Windows (64 bit); a telepítő nagy, mert a kutatási mag a TensorFlow-t is használja.
- A gyorsjelentés-naptár csak NVDA-ra; a közzétett kalibrációs teszt csak NVDA-ra készült.
- Az élő lefedettséghez néhány hét napi futás kell.
- A napi futás csak bekapcsolt gépen történik; kimaradás esetén a következő indításkor pótol.

### Licenc

A program ingyenesen használható **személyes, oktatási és nem kereskedelmi kutatási célra**.
A továbbterjesztés, módosítás és kereskedelmi használat nem megengedett; a forráskód
továbbra is minden jog fenntartásával érhető el. Részletek: `LICENSE`. A mellékelt külső
komponensek licencei: `THIRD_PARTY_NOTICES.txt` (a programmappában).

### Ellenőrzőösszeg

`QuantiMate-Setup-1.0.0.exe` — SHA-256:
`1916ae09222768350a078a4d98b4d87836e12536bc11c1325bd829d5bff0a789`

PowerShellben: `Get-FileHash .\QuantiMate-Setup-1.0.0.exe -Algorithm SHA256`
