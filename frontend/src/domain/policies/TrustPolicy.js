import { psiSeverity } from './RiskSeverityPolicy.js';

/**
 * Bizalmi értékelés (tiszta JS): a közzétett múltbeli kalibrációt és — ha
 * van — az élő napló jelzéseit egyetlen, köznyelvi ítéletté fogja össze.
 *
 * Szintek: 'high' (megbízható), 'medium' (óvatosan), 'low' (ne hagyatkozz rá),
 * 'unknown' (nincs elég adat).
 */
export const TRUST_LEVELS = Object.freeze({
  high: { label: 'MEGBÍZHATÓ', tone: 'ok', score: 0.85 },
  medium: { label: 'ÓVATOSAN', tone: 'watch', score: 0.5 },
  low: { label: 'NE HAGYATKOZZ RÁ', tone: 'alert', score: 0.18 },
  unknown: { label: 'NINCS ELÉG ADAT', tone: 'none', score: 0 },
});

const pct = (value) => `${Math.round(value * 100)} %`;

/**
 * @param {{ calibration: import('../models/CalibrationReport.js').CalibrationReport|null,
 *           version?: string, ledger?: import('../models/LedgerChain.js').LedgerChain|null }} input
 */
export function assessTrust({ calibration, version = 'V8.5', ledger = null }) {
  const reasons = [];
  let level = 'unknown';

  const history = (calibration?.bands ?? [])
    .map((band) => ({ band, coverage: band.version(version)?.calibrated90 }))
    .filter((entry) => entry.coverage);

  if (history.length > 0) {
    const honest = history.filter((entry) => entry.coverage.honest);
    if (honest.length === history.length) {
      level = 'high';
      reasons.push({
        tone: 'ok',
        text: `A közzétett tesztekben a 90 %-os sáv minden horizonton a vállalt arány körül talált (${history
          .map((e) => `${e.band.horizon} nap: ${pct(e.coverage.rate)}`)
          .join(', ')}).`,
      });
    } else {
      level = 'medium';
      const off = history.filter((entry) => !entry.coverage.honest);
      reasons.push({
        tone: 'watch',
        text: `A sáv nem minden horizonton tartotta a vállalt 90 %-ot (${off
          .map((e) => `${e.band.horizon} nap: ${pct(e.coverage.rate)}`)
          .join(', ')}).`,
      });
    }
    const pairs = Math.min(...history.map((e) => e.coverage.pairs));
    reasons.push({ tone: 'none', text: `A múltbeli értékelés ${pairs} független dátumpáron alapul — ez kis minta.` });
  }

  if (!ledger) {
    if (level === 'high') level = 'medium';
    reasons.push({
      tone: 'watch',
      text: 'Élő ellenőrzés még nincs: a napi napló nélkül nem tudjuk, hogy a modell MOST is ilyen jól teljesít-e.',
    });
    return { level, ...TRUST_LEVELS[level], reasons };
  }

  if (!ledger.isIntact) {
    reasons.push({ tone: 'alert', text: 'Az élő napló hash-lánca sérült — az adatok hitelessége nem garantált.' });
    return { level: 'low', ...TRUST_LEVELS.low, reasons };
  }

  const retro = ledger.coverageRetro;
  if (history.length === 0 && retro && retro.realized >= 100 && Math.abs(retro.rate - retro.nominal) <= 0.05) {
    // közzétett teszt nélkül (pl. nem NVDA) a saját visszamenőleges napló adhat óvatos alapot
    level = 'medium';
  }
  if (!ledger.hasLiveCoverage) {
    if (level === 'high') level = 'medium';
    reasons.push({
      tone: 'watch',
      text: retro
        ? `Élő visszamérés még nincs. Visszamenőleg a sáv ${pct(retro.rate)}-ban talált (${retro.realized} nap) — ez biztató, de nem élő bizonyíték.`
        : 'Élő visszamérés még nincs — néhány kereskedési nap után jelenik meg.',
    });
  }

  const coverageTone = ledger.hasLiveCoverage ? ledger.coverageSeverity : 'unknown';
  if (coverageTone === 'alert') {
    level = 'low';
    reasons.push({ tone: 'alert', text: `Élesben a sáv lefedettsége eltér a vállalttól (${pct(ledger.coverage.rate)}).` });
  } else if (coverageTone === 'ok') {
    reasons.push({ tone: 'ok', text: `Élesben is tartja a vállalt lefedettséget (${pct(ledger.coverage.rate)}).` });
  }

  const drift = psiSeverity(ledger.drift?.psi);
  if (drift === 'alert' || ledger.hasCusumAlarm) {
    level = 'low';
    reasons.push({ tone: 'alert', text: 'A piac jelentősen eltér attól, amin a modell tanult (drift-riasztás).' });
  } else if (drift === 'watch') {
    if (level === 'high') level = 'medium';
    reasons.push({ tone: 'watch', text: 'Enyhe eltolódás a bemenő adatokban — érdemes óvatosabbnak lenni.' });
  }
  if (!ledger.hasCusumAlarm && ledger.hadCusumAlarm) {
    reasons.push({ tone: 'none', text: 'Korábban volt drift-riasztás, de az utóbbi visszamérésekben a hiba visszatért a szokásos szintre.' });
  }

  return { level, ...TRUST_LEVELS[level], reasons };
}
