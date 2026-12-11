import { BaseApiService } from './BaseApiService.js';
import { toLedgerChain } from './mappers/ledgerMapper.js';

export class LedgerService extends BaseApiService {
  static endpoint() {
    return '/ledger/status';
  }

  getStatus(options) {
    return this.fetchMapped(LedgerService.endpoint(), toLedgerChain, options);
  }
}
