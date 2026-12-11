import { BaseApiService } from './BaseApiService.js';
import { toForecastModel } from './mappers/forecastMapper.js';

export class ForecastService extends BaseApiService {
  static endpoint(ticker) {
    return `/forecasts/${encodeURIComponent(ticker)}/latest`;
  }

  getLatest(ticker, options) {
    return this.fetchMapped(ForecastService.endpoint(ticker), toForecastModel, options);
  }
}
