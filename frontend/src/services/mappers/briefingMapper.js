import { ValidationError } from '../../core/errors/AppError.js';
import { BriefingHorizon, MarketBriefing } from '../../domain/models/MarketBriefing.js';

/**
 * API-szerződés — `GET /api/v1/briefing/{ticker}`:
 * {
 *   "ticker": "NVDA", "as_of": "2026-12-11", "last_close": 0.0, "model_version": "V8.5",
 *   "regime": {"state": "calm|normal|turbulent", "probability": 0.0, "previous": "calm"} | null,
 *   "volatility": {"daily": 0.0, "vs_typical": 1.0} | null,
 *   "horizons": [{"horizon": 1, "median": 0.0, "lower_90": 0.0, "upper_90": 0.0, "lower_50": 0.0, "upper_50": 0.0}],
 *   "events": [{"type": "earnings", "date": "2027-02-25", "days_until": 12}]
 * }
 */
export function toMarketBriefing(json) {
  if (!json || !Array.isArray(json.horizons)) throw new ValidationError('Hibás összefoglaló-válasz.');
  return new MarketBriefing({
    ticker: json.ticker,
    asOf: json.as_of,
    lastClose: json.last_close,
    modelVersion: json.model_version,
    mode: json.mode ?? null,
    regime: json.regime
      ? Object.freeze({ state: json.regime.state, probability: json.regime.probability, label: json.regime.label ?? null })
      : null,
    volatility: json.volatility
      ? Object.freeze({
          daily: json.volatility.daily,
          vsTypical: json.volatility.vs_typical,
          model: json.volatility.model
            ? Object.freeze({
                sigma: json.volatility.model.sigma,
                name: json.volatility.model.model,
                trainedUntil: json.volatility.model.trained_until,
                validation: json.volatility.model.validation_qlike ?? null,
              })
            : null,
        })
      : null,
    horizons: json.horizons
      .map(
        (h) =>
          new BriefingHorizon({
            horizon: h.horizon,
            median: h.median,
            lower90: h.lower_90,
            upper90: h.upper_90,
            lower50: h.lower_50,
            upper50: h.upper_50,
          }),
      )
      .sort((a, b) => a.horizon - b.horizon),
    events: (json.events ?? []).map((e) =>
      Object.freeze({ type: e.type, date: e.date, daysUntil: e.days_until, source: e.source ?? null }),
    ),
  });
}
