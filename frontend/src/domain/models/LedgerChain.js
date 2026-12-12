/**
 * Az élő predikciós napló (SHA-256 hash-lánc) domain modellje:
 * lánc-integritás, sáv-lefedettség és PSI/CUSUM drift-állapot.
 */
import { coverageSeverity, psiSeverity } from '../policies/RiskSeverityPolicy.js';

export const ENTRY_MODES = Object.freeze({
  live: { label: 'élő', description: 'a következő nyitás előtt rögzítve' },
  catchup: { label: 'pótolt', description: 'kimaradt nap utólagos pótlása' },
  backfill: { label: 'visszamenőleges', description: 'kezdeti feltöltés — nem számít élő teljesítménynek' },
});

export class LedgerEntry {
  constructor({ timestamp, ticker, mode, originDate, targetDate, median, lower, upper, nominal, realized, hash, prevHash, record = null }) {
    Object.assign(this, { timestamp, ticker, mode, originDate, targetDate, median, lower, upper, nominal, realized, hash, prevHash, record });
    Object.freeze(this);
  }

  get modeLabel() {
    return ENTRY_MODES[this.mode]?.label ?? this.mode ?? '—';
  }

  get isRealized() {
    return Number.isFinite(this.realized);
  }

  /** A realizált érték a sávon belülre esett-e (null, ha még nem realizálódott). */
  get insideBand() {
    if (!this.isRealized) return null;
    return this.realized >= this.lower && this.realized <= this.upper;
  }
}

export class LedgerChain {
  constructor({ integrity, coverage, coverageRetro = null, volatilityEvaluation = null, drift, entries }) {
    Object.assign(this, { integrity, coverage, coverageRetro, volatilityEvaluation, drift, entries });
    Object.freeze(this);
  }

  /** Élő QLIKE-összevetés: 'model' (LightGBM jobb), 'ewma', vagy null, ha még nincs adat. */
  get volatilityWinner() {
    const evaluation = this.volatilityEvaluation;
    if (!evaluation || evaluation.n === 0) return null;
    return evaluation.qlikeModel < evaluation.qlikeEwma ? 'model' : 'ewma';
  }

  /** Van-e már élő (előre rögzített) visszamérés — csak ez bizonyít valódi teljesítményt. */
  get hasLiveCoverage() {
    return Boolean(this.coverage && this.coverage.realized > 0);
  }

  /** A legutóbbi visszamért 1 napos előrejelzés kilépett-e a sávból. */
  get lastBandBreach() {
    const last = [...this.entries].reverse().find((entry) => entry.isRealized);
    return last ? !last.insideBand : null;
  }

  get isIntact() {
    return this.integrity.valid;
  }

  /**
   * Az első megmutatott bejegyzés indexe, amelyik a törés helyén vagy utána van
   * (null, ha a lánc ép, vagy a törés a megmutatott szakasz után / helye ismeretlen).
   */
  get brokenEntryIndex() {
    if (this.integrity.valid || this.integrity.brokenAt === null) return null;
    const index = this.entries.findIndex((entry) => entry.record !== null && entry.record >= this.integrity.brokenAt);
    return index >= 0 ? index : null;
  }

  get psiSeverity() {
    return psiSeverity(this.drift?.psi);
  }

  get coverageSeverity() {
    return this.coverage ? coverageSeverity(this.coverage.nominal, this.coverage.ci) : 'unknown';
  }

  /** Friss (az utolsó visszamérések közti) CUSUM-riasztás — csak ez számít a mostani bizalomnál. */
  get hasCusumAlarm() {
    return Boolean(this.drift?.alarmRecent);
  }

  /** Volt-e valaha riasztás (tájékoztató adat). */
  get hadCusumAlarm() {
    return (this.drift?.alarmCount ?? 0) > 0;
  }
}
