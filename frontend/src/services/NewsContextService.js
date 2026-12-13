import { BaseApiService } from './BaseApiService.js';
import { toNewsContext, toNewsHistory } from './mappers/newsContextMapper.js';

export class NewsContextService extends BaseApiService {
  static endpoint(ticker) {
    return `/news-context/${encodeURIComponent(ticker)}`;
  }

  static historyEndpoint(ticker, limit = 60) {
    const safeLimit = Math.max(1, Math.min(250, Math.round(Number(limit) || 60)));
    return `/news-context/${encodeURIComponent(ticker)}/history?limit=${safeLimit}`;
  }

  getContext(ticker, options) {
    return this.fetchMapped(NewsContextService.endpoint(ticker), toNewsContext, options);
  }

  getHistory(ticker, { limit = 60, ...options } = {}) {
    return this.fetchMapped(NewsContextService.historyEndpoint(ticker, limit), toNewsHistory, options);
  }
}
