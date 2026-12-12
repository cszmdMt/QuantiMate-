import { ValidationError } from '../../core/errors/AppError.js';
import { VolatilitySurface } from '../../domain/models/VolatilitySurface.js';

/**
 * API-szerződés — `GET /api/v1/ledger/surface?ticker=…`:
 * { "ticker": "NVDA", "horizons": [1, 5, 21],
 *   "days": [{ "origin_date": "…", "mode": "live|catchup|backfill", "sigma": [0.0, 0.0, 0.0],
 *              "vol_ratio": 0.0, "psi": 0.0, "regime": { "state": "…", "label": "…", "probability": 0.0 } | null }] }
 */
const finiteOrNull = (value) => (Number.isFinite(value) ? value : null);

export function toVolatilitySurface(json) {
  if (!json || !Array.isArray(json.horizons) || !Array.isArray(json.days)) throw new ValidationError('Hibás volatilitás-felület válasz.');
  return new VolatilitySurface({
    ticker: json.ticker,
    horizons: json.horizons,
    days: json.days.map((day) => ({
      originDate: day.origin_date,
      mode: day.mode ?? null,
      sigma: json.horizons.map((_, i) => finiteOrNull(day.sigma?.[i])),
      volRatio: finiteOrNull(day.vol_ratio),
      psi: finiteOrNull(day.psi),
      regime: day.regime?.state
        ? { state: day.regime.state, label: day.regime.label ?? day.regime.state, probability: finiteOrNull(day.regime.probability) }
        : null,
    })),
  });
}
