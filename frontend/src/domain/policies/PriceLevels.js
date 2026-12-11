import { normalCdf, normalQuantile } from './NormalDistribution.js';

/**
 * Árszint-valószínűségek (tiszta JS) driftmentes log-normális modellel.
 *
 *  - „záró”: annak esélye, hogy a tartási idő VÉGÉN az ár a szint alatt / fölött van;
 *  - „érintés”: annak esélye, hogy az ár a tartási idő ALATT bármikor eléri a
 *    szintet (tükrözési elv: P(érintés) = 2 · P(záró a szinten túl)).
 *
 * Stop-lossnál az érintés számít: a stop napközben is kiüthet.
 */

function scaledLogDistance(level, price, dailyVolatility, horizonDays) {
  return Math.log(level / price) / (dailyVolatility * Math.sqrt(Math.max(1, horizonDays)));
}

export function probCloseBelow(level, price, dailyVolatility, horizonDays) {
  return normalCdf(scaledLogDistance(level, price, dailyVolatility, horizonDays));
}

export function probTouch(level, price, dailyVolatility, horizonDays) {
  if (!(level > 0 && price > 0 && dailyVolatility > 0)) return null;
  if (level === price) return 1;
  const x = scaledLogDistance(level, price, dailyVolatility, horizonDays);
  const tail = level < price ? normalCdf(x) : 1 - normalCdf(x);
  return Math.min(1, 2 * tail);
}

/** Az a szint, amelyet az ár a tartási idő alatt `probability` eséllyel érint. */
export function levelForTouchProbability(probability, price, dailyVolatility, horizonDays, side) {
  const spread = dailyVolatility * Math.sqrt(Math.max(1, horizonDays));
  const z = normalQuantile(probability / 2);
  return side === 'below' ? price * Math.exp(spread * z) : price * Math.exp(-spread * z);
}

/** Javasolt stop- és célszintek kockázati profilonként (vételi pozícióra). */
export const LEVEL_PROFILES = Object.freeze([
  { id: 'tight', label: 'szoros', stopTouch: 0.5, description: 'Gyakran kiüt; csak rövid, aktívan figyelt ügylethez.' },
  { id: 'balanced', label: 'kiegyensúlyozott', stopTouch: 0.25, description: 'Kb. 4 esetből 1-szer üt ki pusztán a normál ingadozás miatt.' },
  { id: 'wide', label: 'tág', stopTouch: 0.1, description: 'Ritkán üt ki véletlenül, de találatkor nagyobb a veszteség.' },
]);

export function suggestLevels(price, dailyVolatility, horizonDays) {
  if (!(price > 0 && dailyVolatility > 0)) return [];
  return LEVEL_PROFILES.map((profile) => {
    const stop = levelForTouchProbability(profile.stopTouch, price, dailyVolatility, horizonDays, 'below');
    // Cél: ugyanakkora log-távolság fölfelé — driftmentes modellben ugyanakkora az érintés esélye.
    const target = price * (price / stop);
    return {
      ...profile,
      stop,
      target,
      stopTouchProbability: probTouch(stop, price, dailyVolatility, horizonDays),
      targetTouchProbability: probTouch(target, price, dailyVolatility, horizonDays),
      riskPerShare: price - stop,
    };
  });
}
