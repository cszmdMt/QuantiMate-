/**
 * Fogalomtár: minden szakkifejezés rövid, köznyelvi magyarázattal (tiszta JS).
 * A UI a `Term` komponensen keresztül jeleníti meg őket.
 */
export const GLOSSARY = Object.freeze({
  volatility: {
    term: 'Volatilitás',
    short: 'Mennyire ingadozik az ár.',
    long: 'Az árváltozások szokásos nagysága. Magas volatilitásnál nagyobbak a kilengések felfelé és lefelé is — több a lehetőség, de nagyobb a kockázat.',
  },
  band: {
    term: 'Előrejelzési sáv',
    short: 'Az a tartomány, ahol az ár nagy eséllyel lesz.',
    long: 'A 90 %-os sáv azt jelenti: a modell szerint 10 esetből kb. 9-szer ebben a tartományban zár majd az ár. Nem ígéret, hanem valószínűség.',
  },
  quantile: {
    term: 'Kvantilis',
    short: 'Egy határ, ami alatt a kimenetek adott része marad.',
    long: 'Például az 5 %-os kvantilis alá a lehetséges kimenetek 5 %-a esik. A sávok ilyen határokból állnak.',
  },
  conformal: {
    term: 'Konformális kalibráció',
    short: 'Utólagos igazítás, hogy a sáv tényleg annyiszor találjon, amennyit ígér.',
    long: 'A modell sávjait a múltbeli találati arány alapján szélesíti vagy szűkíti, hogy a 90 %-os sáv valóban kb. 90 %-ban tartalmazza a tényleges árat.',
  },
  cvar: {
    term: 'CVaR (95 %)',
    short: 'A legrosszabb 5 % napok átlagos vesztesége.',
    long: 'Ha a legrosszabb 20 napból 1 bekövetkezik, átlagosan ennyit veszíthetsz egy nap alatt. Szigorúbb mérce, mint a sima VaR.',
  },
  var: {
    term: 'VaR (95 %)',
    short: 'A veszteség, amit 95 %-ban nem lépsz túl.',
    long: '20 napból kb. 19-szer a napi veszteség ennél kisebb. A maradék 1 napon nagyobb is lehet — erre való a CVaR.',
  },
  drawdown: {
    term: 'Maximális visszaesés',
    short: 'A legnagyobb esés egy csúcsról a következő mélypontig.',
    long: 'Megmutatja, mekkora „gödröt” kellett volna kibírni. −30 % azt jelenti, hogy a tőke egy időre a csúcs 70 %-ára esett.',
  },
  sharpe: {
    term: 'Sharpe-ráta',
    short: 'Hozam a vállalt kockázathoz mérve.',
    long: 'Minél magasabb, annál több hozam jutott egységnyi ingadozásra. 1 fölött jónak számít, 0 alatt a stratégia veszteséges volt.',
  },
  regime: {
    term: 'Piaci rezsim',
    short: 'A piac aktuális „hangulata”: nyugodt vagy turbulens.',
    long: 'A modell rejtett állapotokkal (HMM) becsli, hogy a piac éppen csendes, trendelő vagy zaklatott szakaszban van-e. Turbulens rezsimben óvatosabb pozícióméret javasolt.',
  },
  drift: {
    term: 'Drift',
    short: 'A piac másképp viselkedik, mint amin a modell tanult.',
    long: 'Ha a bemenő adatok eloszlása eltolódik (PSI, CUSUM), a modell becslései kevésbé megbízhatók. Ilyenkor érdemes óvatosabbnak lenni.',
  },
  stopLoss: {
    term: 'Stop-loss',
    short: 'Ár, aminél automatikusan kiszállsz, hogy korlátozd a veszteséget.',
    long: 'Ha túl közel teszed, a normál ingadozás is kiüthet; ha túl messze, nagyobb lehet a veszteség. A jó stop a várható ingadozáshoz igazodik.',
  },
  positionSize: {
    term: 'Pozícióméret',
    short: 'Mekkora összeget teszel egy ügyletbe.',
    long: 'A kockázatkezelés legfontosabb eszköze: nem az dönt, mennyit nyerhetsz, hanem hogy egy rossz kimenetel mennyit visz el a tőkédből.',
  },
  coverage: {
    term: 'Lefedettség',
    short: 'Milyen gyakran esett a tényleges ár a sávba.',
    long: 'Ha a 90 %-os sáv 90 % körül talál, a modell őszinte a saját bizonytalanságáról. Jóval kevesebb találat túlzott magabiztosságot jelez.',
  },
  earnings: {
    term: 'Gyorsjelentés',
    short: 'A cég negyedéves eredményeinek közzététele.',
    long: 'A jelentés körüli napokban az ár jellemzően sokkal nagyobbat mozdulhat a szokásosnál — ilyenkor a kockázat is nagyobb.',
  },
  naive: {
    term: 'Naiv referencia',
    short: '„Holnap is annyi lesz, mint ma” — a legegyszerűbb becslés.',
    long: 'Ehhez mérjük a modellt. Ha a modell nem jobb nála, nem érdemes a bonyolultabb becslésre hagyatkozni.',
  },
  newsContext: {
    term: 'Hírkörnyezet',
    short: 'A friss hírek és bejelentések kockázati összefoglalója.',
    long: 'A modell a piaci árakból és múltbeli ingadozásból számol, a friss híreket nem látja. A hírkörnyezet külön mutatja, hogy a hírek alapján nagyobb kilengésre érdemes-e számítani — irányt nem jósol.',
  },
  secFiling: {
    term: 'SEC-bejelentés',
    short: 'Hivatalos cégközlemény az amerikai tőzsdefelügyeletnél (SEC): 8-K, 10-Q vagy 10-K.',
    long: 'A 8-K soron kívüli bejelentés lényeges eseményekről (pl. vezetőségváltás, felvásárlás, hatósági eljárás); a 10-Q a negyedéves, a 10-K az éves jelentés. A típus a cím elején látszik. Az ilyen közlemények gyakran megnövelik a rövid távú bizonytalanságot.',
  },
  volatilitySwing: {
    term: 'Kilengés',
    short: 'Az ár szokásosnál nagyobb mozgása bármelyik irányba.',
    long: 'Azt jelzi, milyen széles tartományban mozoghat az ár rövid idő alatt. Nagyobb kilengésnél nagyobb az esély, hogy az ár átlépi a becsült sáv szélét — ez kockázatot jelent, nem irányt.',
  },
});

export function glossaryEntry(id) {
  return GLOSSARY[id] ?? null;
}
