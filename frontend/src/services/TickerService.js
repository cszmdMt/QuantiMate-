import { ValidationError } from '../core/errors/AppError.js';
import { BaseApiService } from './BaseApiService.js';

/** `/api/v1/tickers` → [{ticker, asOf}] — a napi feladat által követett részvények. */
export function toTickers(json) {
  if (!Array.isArray(json)) throw new ValidationError('Hibás tickerlista-válasz.');
  return json.map((item) => Object.freeze({ ticker: String(item.ticker).toUpperCase(), asOf: item.as_of ?? null }));
}

export class TickerService extends BaseApiService {
  list(options) {
    return this.fetchMapped('/tickers', toTickers, options);
  }
}
