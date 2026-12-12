import { ValidationError } from '../../core/errors/AppError.js';
import { ForecastModel, HorizonForecast, QUANTILE_LEVELS } from '../../domain/models/ForecastModel.js';

/**
 * API-szerződés — `GET /api/v1/forecasts/{ticker}/latest`:
 * {
 *   "ticker": "NVDA", "origin_date": "2025-11-12", "origin_price": 0.0, "model_version": "V8.5",
 *   "horizons": [{
 *     "horizon": 1, "target_date": "2025-11-13",
 *     "quantiles": {"0.05": 0.0, "0.25": 0.0, "0.5": 0.0, "0.75": 0.0, "0.95": 0.0},
 *     "conformal": {"lower_90": 0.0, "upper_90": 0.0, "lower_50": 0.0, "upper_50": 0.0} | null
 *   }]
 * }
 */
function toQuantiles(json) {
  const quantiles = {};
  for (const level of QUANTILE_LEVELS) {
    const value = json?.[String(level)];
    if (!Number.isFinite(value)) throw new ValidationError(`Hiányzó kvantilis: ${level}`);
    quantiles[level] = value;
  }
  return Object.freeze(quantiles);
}

function toConformal(json) {
  if (!json) return null;
  return Object.freeze({
    lower90: json.lower_90,
    upper90: json.upper_90,
    lower50: json.lower_50,
    upper50: json.upper_50,
  });
}

export function toForecastModel(json) {
  if (!json || !Array.isArray(json.horizons)) throw new ValidationError('Hibás forecast válasz.');
  return new ForecastModel({
    ticker: json.ticker,
    originDate: json.origin_date,
    originPrice: json.origin_price,
    modelVersion: json.model_version,
    mode: json.mode ?? null,
    horizons: json.horizons
      .map(
        (horizon) =>
          new HorizonForecast({
            horizon: horizon.horizon,
            targetDate: horizon.target_date,
            quantiles: toQuantiles(horizon.quantiles),
            conformal: toConformal(horizon.conformal),
          }),
      )
      .sort((a, b) => a.horizon - b.horizon),
  });
}
