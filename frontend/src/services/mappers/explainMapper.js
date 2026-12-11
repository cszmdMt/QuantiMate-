import { ValidationError } from '../../core/errors/AppError.js';

/**
 * API-szerződés — `GET /api/v1/explain/{ticker}/latest`:
 * {
 *   "ticker": "NVDA", "as_of": "2026-12-11", "target": "volatility", "horizon": 5,
 *   "method": "purged_mda|treeshap",
 *   "drivers": [{"feature": "days_to_earnings", "group": "earnings", "importance": 0.31, "direction": "up"}]
 * }
 */
export function toExplanation(json) {
  if (!json || !Array.isArray(json.drivers)) throw new ValidationError('Hibás magyarázat-válasz.');
  return Object.freeze({
    ticker: json.ticker,
    asOf: json.as_of,
    target: json.target,
    horizon: json.horizon,
    method: json.method,
    drivers: json.drivers.map((d) =>
      Object.freeze({ feature: d.feature, group: d.group, importance: d.importance, direction: d.direction === 'down' ? 'down' : 'up' }),
    ),
  });
}
