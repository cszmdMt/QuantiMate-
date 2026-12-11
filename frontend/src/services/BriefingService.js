import { BaseApiService } from './BaseApiService.js';
import { toMarketBriefing } from './mappers/briefingMapper.js';

export class BriefingService extends BaseApiService {
  static endpoint(ticker) {
    return `/briefing/${encodeURIComponent(ticker)}`;
  }

  getBriefing(ticker, options) {
    return this.fetchMapped(BriefingService.endpoint(ticker), toMarketBriefing, options);
  }
}
