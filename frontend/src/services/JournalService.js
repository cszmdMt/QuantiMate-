import { BaseApiService } from './BaseApiService.js';
import { fromTradeDraft, toJournalStats, toTrade } from './mappers/journalMapper.js';

export class JournalService extends BaseApiService {
  listTrades(options) {
    return this.fetchMapped('/journal/trades', (json) => json.map(toTrade), options);
  }

  getStats(options) {
    return this.fetchMapped('/journal/stats', toJournalStats, options);
  }

  async record(draft) {
    return toTrade(await this.http.post('/journal/trades', fromTradeDraft(draft)));
  }

  async close(tradeId, exitDate, exitPrice) {
    return toTrade(await this.http.patch(`/journal/trades/${tradeId}/close`, { exit_date: exitDate, exit_price: Number(exitPrice) }));
  }

  remove(tradeId) {
    return this.http.delete(`/journal/trades/${tradeId}`);
  }
}
