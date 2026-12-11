/**
 * Az élő predikciós napló (SHA-256 hash-lánc) domain modellje:
 * lánc-integritás, sáv-lefedettség és PSI/CUSUM drift-állapot.
 */
import { coverageSeverity, psiSeverity } from '../policies/RiskSeverityPolicy.js';

export class LedgerEntry {
  constructor({ timestamp, ticker, targetDate, median, lower, upper, realized, hash, prevHash }) {
    Object.assign(this, { timestamp, ticker, targetDate, median, lower, upper, realized, hash, prevHash });
    Object.freeze(this);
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
  constructor({ integrity, coverage, drift, entries }) {
    Object.assign(this, { integrity, coverage, drift, entries });
    Object.freeze(this);
  }

  get isIntact() {
    return this.integrity.valid;
  }

  get psiSeverity() {
    return psiSeverity(this.drift?.psi);
  }

  get coverageSeverity() {
    return this.coverage ? coverageSeverity(this.coverage.nominal, this.coverage.ci) : 'unknown';
  }

  get hasCusumAlarm() {
    return this.drift?.alarmAt !== null && this.drift?.alarmAt !== undefined;
  }
}
