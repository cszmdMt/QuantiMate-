import { describe, expect, it } from 'vitest';
import { toVolatilitySurface } from '../../src/services/mappers/surfaceMapper.js';

const json = {
  ticker: 'NVDA',
  horizons: [1, 5, 21],
  days: [
    { origin_date: '2026-12-10', mode: 'backfill', sigma: [0.02, 0.05, 0.1], vol_ratio: 0.9, psi: 0.1, regime: null },
    { origin_date: '2026-12-11', mode: 'live', sigma: [0.03, null, 0.12], vol_ratio: 1.2, psi: null, regime: { state: 'turbulent', label: 'Turbulens', probability: 0.53 } },
  ],
};

describe('volatilitás-felület mapper', () => {
  it('a napokat és a horizontonkénti sigmát átveszi, hiányzó értéket nullként', () => {
    const surface = toVolatilitySurface(json);
    expect(surface.horizons).toEqual([1, 5, 21]);
    expect(surface.days[1].sigma).toEqual([0.03, null, 0.12]);
    expect(surface.days[1].psi).toBeNull();
    expect(surface.maxSigma).toBeCloseTo(0.12);
  });

  it('rezsim csak ott van, ahol a napló rögzítette', () => {
    const surface = toVolatilitySurface(json);
    expect(surface.days[0].regime).toBeNull();
    expect(surface.days[1].regime).toEqual({ state: 'turbulent', label: 'Turbulens', probability: 0.53 });
    expect(surface.hasRegimes).toBe(true);
  });

  it('üres felület és hibás válasz', () => {
    expect(toVolatilitySurface({ ticker: 'X', horizons: [], days: [] }).isEmpty).toBe(true);
    expect(() => toVolatilitySurface({})).toThrow();
  });
});
