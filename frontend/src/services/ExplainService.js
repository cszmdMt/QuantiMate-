import { BaseApiService } from './BaseApiService.js';
import { toExplanation } from './mappers/explainMapper.js';

export class ExplainService extends BaseApiService {
  static endpoint(ticker) {
    return `/explain/${encodeURIComponent(ticker)}/latest`;
  }

  getLatest(ticker, options) {
    return this.fetchMapped(ExplainService.endpoint(ticker), toExplanation, options);
  }
}
