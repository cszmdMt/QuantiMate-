import { describe, expect, it } from 'vitest';
import { marketSignal, marketState } from '../../src/domain/policies/MarketSignals.js';

const state = (asOf, regime = 'calm') => ({ asOf, regime });

describe('piaci jelzések hangja', () => {
  it('előzmény nélkül nem jelez', () => {
    expect(marketSignal(null, state('2026-12-11'))).toBeNull();
    expect(marketSignal(state('2026-12-11'), null)).toBeNull();
  });

  it('ugyanarra vagy régebbi napra nem jelez', () => {
    expect(marketSignal(state('2026-12-11'), state('2026-12-11'))).toBeNull();
    expect(marketSignal(state('2026-12-11'), state('2026-12-10'))).toBeNull();
  });

  it('új napra változatlan rezsimmel: új előrejelzés', () => {
    expect(marketSignal(state('2026-12-10'), state('2026-12-11'))).toBe('forecast');
  });

  it('új napra más rezsimmel: rezsimváltás', () => {
    expect(marketSignal(state('2026-12-10', 'calm'), state('2026-12-11', 'turbulent'))).toBe('regime');
  });

  it('ismeretlen rezsimnél nem állít rezsimváltást', () => {
    expect(marketSignal(state('2026-12-10', null), state('2026-12-11', 'turbulent'))).toBe('forecast');
  });

  it('az összefoglalóból csak dátummal képez állapotot', () => {
    expect(marketState(null)).toBeNull();
    expect(marketState({ asOf: null })).toBeNull();
    expect(marketState({ asOf: '2026-12-11', regime: { state: 'normal' } })).toEqual({ asOf: '2026-12-11', regime: 'normal' });
    expect(marketState({ asOf: '2026-12-11', regime: null })).toEqual({ asOf: '2026-12-11', regime: null });
  });
});
