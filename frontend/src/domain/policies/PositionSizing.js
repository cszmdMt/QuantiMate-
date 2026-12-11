import { normalPdf, normalQuantile } from './NormalDistribution.js';

/**
 * Pozícióméretezés (tiszta JS). Két független módszer, a szigorúbb dönt:
 *
 *  1. Stop-alapú (fix kockázati hányad): ha a stop-loss kiüt, legfeljebb a
 *     tőke `riskFraction`-nyi része vész el.  pozíció = kockázat / (belépő − stop) × belépő
 *  2. Volatilitás-alapú (CVaR): a tartási idő legrosszabb 5 %-ában várható
 *     átlagos veszteség se lépje túl a kockázati keretet.  Normális közelítéssel
 *     CVaR₉₅ = σ·√h · φ(z₀.₉₅) / 0.05 ≈ 2.063 · σ·√h.
 *
 * Feltételezés: rövid távon nulla várható hozam, log-normális ár — ez szándékosan
 * óvatos, és nem épít irányjóslatra.
 */

export const CONFIDENCE = 0.95;

/** A tartási idő alatti relatív CVaR (95 %) normális közelítéssel. */
export function cvarFraction(dailyVolatility, horizonDays, confidence = CONFIDENCE) {
  const sigma = dailyVolatility * Math.sqrt(Math.max(1, horizonDays));
  const z = normalQuantile(confidence);
  return (sigma * normalPdf(z)) / (1 - confidence);
}

/** A tartási idő alatti relatív VaR (95 %). */
export function varFraction(dailyVolatility, horizonDays, confidence = CONFIDENCE) {
  return dailyVolatility * Math.sqrt(Math.max(1, horizonDays)) * normalQuantile(confidence);
}

/**
 * @param {{ capital: number, riskFraction: number, entryPrice: number, stopPrice?: number|null,
 *           dailyVolatility?: number|null, horizonDays: number, regimeMultiplier?: number }} input
 * @returns {{ valid: boolean, errors: string[], riskBudget: number, byStop: object|null,
 *             byVolatility: object|null, recommended: object|null, warnings: string[] }}
 */
export function sizePosition({
  capital,
  riskFraction,
  entryPrice,
  stopPrice = null,
  dailyVolatility = null,
  horizonDays = 5,
  regimeMultiplier = 1,
}) {
  const errors = [];
  if (!(capital > 0)) errors.push('Adj meg pozitív tőkét.');
  if (!(riskFraction > 0 && riskFraction <= 0.2)) errors.push('A kockázati keret 0 és 20 % közé essen.');
  if (!(entryPrice > 0)) errors.push('Adj meg pozitív belépési árat.');
  if (stopPrice !== null && !(stopPrice > 0 && stopPrice < entryPrice)) {
    errors.push('Vételi pozíciónál a stop-loss a belépési ár alatt legyen.');
  }
  if (stopPrice === null && !(dailyVolatility > 0)) {
    errors.push('Adj meg stop-losst vagy várható napi ingadozást.');
  }
  if (errors.length) {
    return { valid: false, errors, riskBudget: 0, byStop: null, byVolatility: null, recommended: null, warnings: [] };
  }

  const multiplier = Math.min(1, Math.max(0, regimeMultiplier));
  const riskBudget = capital * riskFraction * multiplier;
  const build = (method, lossFraction) => {
    const positionValue = riskBudget / lossFraction;
    const shares = Math.floor(positionValue / entryPrice);
    const cappedShares = Math.min(shares, Math.floor(capital / entryPrice));
    return {
      method,
      lossFraction,
      shares: cappedShares,
      positionValue: cappedShares * entryPrice,
      capitalShare: (cappedShares * entryPrice) / capital,
      cappedByCapital: cappedShares < shares,
      worstCaseLoss: cappedShares * entryPrice * lossFraction,
    };
  };

  const byStop = stopPrice !== null ? build('stop', (entryPrice - stopPrice) / entryPrice) : null;
  const byVolatility = dailyVolatility > 0 ? build('volatility', cvarFraction(dailyVolatility, horizonDays)) : null;
  const candidates = [byStop, byVolatility].filter(Boolean);
  const recommended = candidates.reduce((best, c) => (best === null || c.shares < best.shares ? c : best), null);

  const warnings = [];
  if (recommended?.cappedByCapital) warnings.push('A kockázati keret nagyobb pozíciót engedne, mint a teljes tőkéd — tőkeáttételt nem számolunk.');
  if (recommended && recommended.shares === 0) warnings.push('A keret ennél az árnál egy darabra sem elég — növeld a keretet vagy válassz távolabbi stopot.');
  if (byStop && dailyVolatility > 0) {
    const dailyMove = dailyVolatility * entryPrice;
    if (entryPrice - stopPrice < dailyMove) warnings.push('A stop közelebb van, mint egy átlagos napi mozgás — a normál ingadozás is könnyen kiütheti.');
  }
  if (multiplier < 1) warnings.push(`Turbulens piaci rezsim: a keretet ${Math.round(multiplier * 100)} %-ra csökkentettük.`);

  return { valid: true, errors: [], riskBudget, byStop, byVolatility, recommended, warnings };
}

/**
 * Napi volatilitás visszafejtése egy előrejelzési sávból: a log-szélesség a
 * két kvantilis távolsága (pl. 90 % → ±1.645σ√h).
 */
export function dailyVolatilityFromBand(lower, upper, horizonDays, coverage = 0.9) {
  if (!(lower > 0 && upper > lower)) return null;
  const z = normalQuantile(0.5 + coverage / 2);
  return Math.log(upper / lower) / (2 * z * Math.sqrt(Math.max(1, horizonDays)));
}
