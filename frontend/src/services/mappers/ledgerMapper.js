import { ValidationError } from '../../core/errors/AppError.js';
import { LedgerChain, LedgerEntry } from '../../domain/models/LedgerChain.js';

/**
 * API-szerződés — `GET /api/v1/ledger/status`:
 * {
 *   "chain": {"valid": true, "records": 0, "broken_at": null, "reason": null},
 *   "coverage": {"nominal": 0.9, "realized": 0, "coverage": 0.0, "ci": [0.0, 0.0]} | null,   // csak élő
 *   "coverage_retro": {…} | null,                                                           // pótolt + visszamenőleges
 *   "drift": {"psi": 0.0, "cusum": [0.0], "alarm_at": null, "threshold": 0.0} | null,
 *   "entries": [{"timestamp": "…", "ticker": "NVDA", "mode": "live|catchup|backfill", "origin_date": "…",
 *                "target_date": "…", "median": 0.0, "lower": 0.0, "upper": 0.0, "nominal": 0.9,
 *                "realized": null, "hash": "…", "prev_hash": "…",
 *                "record": 0}]   // a bejegyzés helye a teljes láncban (0-tól, mint a broken_at)
 * }
 * A lánc a quantimate `live_ledger` algoritmusát követi (kanonikus JSON → SHA-256).
 */
const toCoverage = (coverage) =>
  coverage
    ? Object.freeze({
        nominal: coverage.nominal ?? 0.9,
        realized: coverage.realized ?? 0,
        rate: coverage.coverage ?? null,
        ci: Array.isArray(coverage.ci) ? coverage.ci : null,
      })
    : null;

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
    coverage: toCoverage(coverage),
    coverageRetro: toCoverage(json.coverage_retro),
    volatilityEvaluation: json.volatility_evaluation
      ? Object.freeze({
          n: json.volatility_evaluation.n ?? 0,
          qlikeModel: json.volatility_evaluation.qlike_model,
          qlikeEwma: json.volatility_evaluation.qlike_ewma,
          modelBetterShare: json.volatility_evaluation.model_better_share,
        })
      : null,
    drift: drift
      ? Object.freeze({
          psi: drift.psi,
          cusum: Array.isArray(drift.cusum) ? drift.cusum : [],
          alarmAt: drift.alarm_at ?? null,
          alarmCount: drift.alarm_count ?? (drift.alarm_at !== null && drift.alarm_at !== undefined ? 1 : 0),
          // régebbi válaszban nincs ilyen mező: akkor bármely riasztást frissnek tekintünk (óvatos alapértelmezés)
          alarmRecent: drift.alarm_recent ?? (drift.alarm_at !== null && drift.alarm_at !== undefined),
          threshold: drift.threshold ?? null,
        })
      : null,
    entries: (json.entries ?? []).map(
      (entry) =>
        new LedgerEntry({
          timestamp: entry.timestamp,
          ticker: entry.ticker,
          mode: entry.mode ?? null,
          originDate: entry.origin_date ?? null,
          targetDate: entry.target_date,
          median: entry.median,
          lower: entry.lower ?? entry.lo85,
          upper: entry.upper ?? entry.hi85,
          nominal: entry.nominal ?? 0.85,
          realized: entry.realized,
          hash: entry.hash,
          prevHash: entry.prev_hash,
          record: Number.isInteger(entry.record) ? entry.record : null,
        }),
    ),
  });
}
