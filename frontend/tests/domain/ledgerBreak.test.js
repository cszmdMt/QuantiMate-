import { describe, expect, it } from 'vitest';
import { toLedgerChain } from '../../src/services/mappers/ledgerMapper.js';

function chainJson({ valid = true, brokenAt = null, records = [3, 7, 11] } = {}) {
  return {
    chain: { valid, records: 20, broken_at: brokenAt, reason: valid ? null : 'prev_hash lánc-törés' },
    coverage: null,
    drift: null,
    entries: records.map((record, i) => ({
      ticker: 'NVDA',
      origin_date: `2026-12-0${i + 1}`,
      target_date: `2026-12-0${i + 2}`,
      median: 100,
      lower: 95,
      upper: 105,
      realized: null,
      hash: `h${i}`,
      prev_hash: `p${i}`,
      record,
    })),
  };
}

describe('a lánc törésének helye', () => {
  it('a mapper átveszi a bejegyzés lánc-pozícióját', () => {
    const chain = toLedgerChain(chainJson());
    expect(chain.entries.map((entry) => entry.record)).toEqual([3, 7, 11]);
  });

  it('ép láncnál nincs törési pont', () => {
    expect(toLedgerChain(chainJson()).brokenEntryIndex).toBeNull();
  });

  it('a törés az első olyan blokknál van, amely a hibás sornál vagy utána áll', () => {
    expect(toLedgerChain(chainJson({ valid: false, brokenAt: 5 })).brokenEntryIndex).toBe(1);
    expect(toLedgerChain(chainJson({ valid: false, brokenAt: 7 })).brokenEntryIndex).toBe(1);
    expect(toLedgerChain(chainJson({ valid: false, brokenAt: 0 })).brokenEntryIndex).toBe(0);
  });

  it('ha a törés a megmutatott szakaszon túl van, vagy a pozíció ismeretlen, nincs blokk-szintű helye', () => {
    expect(toLedgerChain(chainJson({ valid: false, brokenAt: 15 })).brokenEntryIndex).toBeNull();
    const legacy = chainJson({ valid: false, brokenAt: 5 });
    for (const entry of legacy.entries) delete entry.record;
    expect(toLedgerChain(legacy).brokenEntryIndex).toBeNull();
  });
});
