/**
 * Kockázati súlyossági szabályok (Strategy): egy mutató értékéből
 * megjelenítési szintet ad ('ok' | 'watch' | 'alert'). Tiszta JS.
 */

/** PSI (Population Stability Index): < 0.10 stabil, 0.10–0.25 figyelendő, > 0.25 jelentős eltolódás. */
export const PSI_THRESHOLDS = Object.freeze({ watch: 0.1, alert: 0.25 });

export function psiSeverity(psi) {
  if (!Number.isFinite(psi)) return 'unknown';
  if (psi > PSI_THRESHOLDS.alert) return 'alert';
  if (psi >= PSI_THRESHOLDS.watch) return 'watch';
  return 'ok';
}

/** Maximális visszaesés (negatív szám): −20 % felett figyelendő, −35 % felett riasztás. */
export function drawdownSeverity(maxDrawdown) {
  if (!Number.isFinite(maxDrawdown)) return 'unknown';
  if (maxDrawdown <= -0.35) return 'alert';
  if (maxDrawdown <= -0.2) return 'watch';
  return 'ok';
}

/** Sharpe-ráta: < 0 riasztás, 0–0.5 figyelendő. */
export function sharpeSeverity(sharpe) {
  if (!Number.isFinite(sharpe)) return 'unknown';
  if (sharpe < 0) return 'alert';
  if (sharpe < 0.5) return 'watch';
  return 'ok';
}

/** Sávlefedettség a névleges szinthez képest (pl. 85 %): a Wilson-intervallum tartalmazza-e. */
export function coverageSeverity(nominal, ci) {
  if (!ci) return 'unknown';
  const [lower, upper] = ci;
  return nominal >= lower && nominal <= upper ? 'ok' : 'alert';
}
