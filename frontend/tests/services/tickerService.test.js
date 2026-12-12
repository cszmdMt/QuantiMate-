import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/core/errors/AppError.js';
import { LedgerService } from '../../src/services/LedgerService.js';
import { toTickers } from '../../src/services/TickerService.js';

describe('tickerek', () => {
  it('lista: nagybetűs ticker, hiányzó dátum null', () => {
    expect(toTickers([{ ticker: 'nvda', as_of: '2026-12-11' }, { ticker: 'AMD', as_of: null }])).toEqual([
      { ticker: 'NVDA', asOf: '2026-12-11' },
      { ticker: 'AMD', asOf: null },
    ]);
    expect(() => toTickers(null)).toThrow(ValidationError);
  });

  it('a ledger-lekérés a tickert lekérdezési paraméterként adja át', async () => {
    const seen = [];
    const http = { get: async (path) => { seen.push(path); return { chain: { valid: true, records: 0 }, entries: [] }; } };
    const service = new LedgerService(http);
    await service.getStatus({}, 'AMD');
    await service.getStatus({});
    expect(seen).toEqual(['/ledger/status?ticker=AMD', '/ledger/status']);
  });
});
