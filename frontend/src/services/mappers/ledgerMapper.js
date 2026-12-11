import { ValidationError } from '../../core/errors/AppError.js';
import { LedgerChain, LedgerEntry } from '../../domain/models/LedgerChain.js';

/**
 * API-szerződés — `GET /api/v1/ledger/status`:
 * {
 *   "chain": {"valid": true, "records": 0, "broken_at": null, "reason": null},
 *   "coverage": {"nominal": 0.85, "realized": 0, "coverage": 0.0, "ci": [0.0, 0.0]} | null,
 *   "drift": {"psi": 0.0, "cusum": [0.0], "alarm_at": null, "threshold": 0.0} | null,
 *   "entries": [{"timestamp": "…", "ticker": "NVDA", "target_date": "…", "median": 0.0,
 *                "lo85": 0.0, "hi85": 0.0, "realized": null, "hash": "…", "prev_hash": "…"}]
 * }
 * A mezők a quantimate `live_ledger` (verify_chain, monthly_report, psi, cusum) kimenetét követik.
 */
export function toLedgerChain(json) {
  if (!json?.chain) throw new ValidationError('Hibás ledger válasz.');
  const { chain, coverage, drift } = json;
  return new LedgerChain({
    integrity: Object.freeze({
      valid: Boolean(chain.valid),
      records: chain.records ?? 0,
      brokenAt: chain.broken_at ?? null,
      reason: chain.reason ?? null,
    }),
    coverage: coverage
      ? Object.freeze({
          nominal: coverage.nominal ?? 0.85,
          realized: coverage.realized ?? 0,
          rate: coverage.coverage ?? null,
          ci: Array.isArray(coverage.ci) ? coverage.ci : null,
        })
      : null,
    drift: drift
      ? Object.freeze({
          psi: drift.psi,
          cusum: Array.isArray(drift.cusum) ? drift.cusum : [],
          alarmAt: drift.alarm_at ?? null,
          threshold: drift.threshold ?? null,
        })
      : null,
    entries: (json.entries ?? []).map(
      (entry) =>
        new LedgerEntry({
          timestamp: entry.timestamp,
          ticker: entry.ticker,
          targetDate: entry.target_date,
          median: entry.median,
          lower: entry.lo85,
          upper: entry.hi85,
          realized: entry.realized,
          hash: entry.hash,
          prevHash: entry.prev_hash,
        }),
    ),
  });
}
