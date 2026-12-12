import { describe, expect, it } from 'vitest';
import { CURATED_TICKERS, seedFor, themeForTicker } from '../../src/domain/policies/TickerTheme.js';

const HEX = /^#[0-9a-f]{6}$/;

describe('tickertéma', () => {
  it('a követett tickereknek saját, egymástól eltérő témájuk van', () => {
    const accents = CURATED_TICKERS.map((ticker) => themeForTicker(ticker).accent);
    expect(new Set(accents).size).toBe(CURATED_TICKERS.length);
  });

  it('kis- és nagybetűtől, szóköztől független', () => {
    expect(themeForTicker(' nvda ')).toBe(themeForTicker('NVDA'));
  });

  it('ismeretlen tickerre determinisztikus, érvényes színű téma', () => {
    const a = themeForTicker('TSLA');
    const b = themeForTicker('TSLA');
    expect(a).toEqual(b);
    for (const key of ['accent', 'accentSoft', 'nebula']) expect(a[key]).toMatch(HEX);
    expect(themeForTicker('AAPL').accent).not.toBe(a.accent);
  });

  it('üres tickerre az alapértelmezett téma', () => {
    expect(themeForTicker('').ticker).toBe('NVDA');
    expect(themeForTicker(null).ticker).toBe('NVDA');
  });

  it('a mag stabil 32 bites egész', () => {
    expect(seedFor('NVDA')).toBe(seedFor('nvda'));
    expect(Number.isInteger(seedFor('MSFT'))).toBe(true);
    expect(seedFor('MSFT')).toBeGreaterThanOrEqual(0);
    expect(seedFor('MSFT')).toBeLessThan(2 ** 32);
  });
});
