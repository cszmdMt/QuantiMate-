import { describe, expect, it } from 'vitest';
import { emptyTradeDraft, syncDraftTicker } from '../../src/domain/models/Trade.js';

describe('ügylet-űrlap tickere', () => {
  it('érintetlen űrlapon átveszi a kiválasztott tickert', () => {
    expect(syncDraftTicker(emptyTradeDraft(), 'AMD').ticker).toBe('AMD');
  });

  it('félig kitöltött ügylet tickerét nem írja át', () => {
    const started = emptyTradeDraft({ entryPrice: '420' });
    expect(syncDraftTicker(started, 'MSFT')).toBe(started);
  });

  it('azonos vagy hiányzó tickernél ugyanazt az objektumot adja vissza', () => {
    const draft = emptyTradeDraft({ ticker: 'AMD' });
    expect(syncDraftTicker(draft, 'AMD')).toBe(draft);
    expect(syncDraftTicker(draft, null)).toBe(draft);
  });
});
