import { BaseApiService } from './BaseApiService.js';
import { toLedgerChain } from './mappers/ledgerMapper.js';
import { toVolatilitySurface } from './mappers/surfaceMapper.js';

export class LedgerService extends BaseApiService {
  static endpoint() {
    return '/ledger/status';
  }

  static surfaceEndpoint() {
    return '/ledger/surface';
  }

  getStatus(options, ticker = null) {
    return this.fetchMapped(`${LedgerService.endpoint()}${LedgerService.#query(ticker)}`, toLedgerChain, options);
  }

  /** A napló volatilitás-felülete (horizontonkénti sigma naponként, rezsimmel, ha rögzítették). */
  getSurface(options, ticker = null) {
    return this.fetchMapped(`${LedgerService.surfaceEndpoint()}${LedgerService.#query(ticker)}`, toVolatilitySurface, options);
  }

  static #query(ticker) {
    return ticker ? `?ticker=${encodeURIComponent(ticker)}` : '';
  }
}
