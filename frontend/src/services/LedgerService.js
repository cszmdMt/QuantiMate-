import { BaseApiService } from './BaseApiService.js';
import { toLedgerChain } from './mappers/ledgerMapper.js';

export class LedgerService extends BaseApiService {
  static endpoint() {
    return '/ledger/status';
  }

  getStatus(options, ticker = null) {
    const query = ticker ? `?ticker=${encodeURIComponent(ticker)}` : '';
    return this.fetchMapped(`${LedgerService.endpoint()}${query}`, toLedgerChain, options);
  }
}
