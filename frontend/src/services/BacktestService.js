import { BaseApiService } from './BaseApiService.js';
import { toBacktestReport } from './mappers/backtestMapper.js';

export class BacktestService extends BaseApiService {
  static endpoint(sizing) {
    return `/backtests/latest?sizing=${encodeURIComponent(sizing)}`;
  }

  getLatest(sizing, options) {
    return this.fetchMapped(BacktestService.endpoint(sizing), toBacktestReport, options);
  }
}
