import { describe, expect, it } from 'vitest';
import { normalCdf, normalQuantile } from '../../src/domain/policies/NormalDistribution.js';
import { cvarFraction, dailyVolatilityFromBand, sizePosition } from '../../src/domain/policies/PositionSizing.js';
import { levelForTouchProbability, probTouch, suggestLevels } from '../../src/domain/policies/PriceLevels.js';

describe('normális eloszlás', () => {
  it('Φ és Φ⁻¹ ismert értékei', () => {
    expect(normalCdf(1.645)).toBeCloseTo(0.95, 3);
    expect(normalQuantile(0.975)).toBeCloseTo(1.959964, 5);
    expect(normalCdf(normalQuantile(0.123))).toBeCloseTo(0.123, 6);
  });
});

describe('pozícióméret', () => {
  it('stop-alapú méretezés: a kockázati keret / stop-távolság', () => {
    const result = sizePosition({ capital: 10000, riskFraction: 0.02, entryPrice: 100, stopPrice: 95, horizonDays: 5 });
    expect(result.valid).toBe(true);
    expect(result.byStop.shares).toBe(40);
    expect(result.recommended.method).toBe('stop');
  });

  it('a szigorúbb (kevesebb darabot adó) módszer nyer', () => {
    const result = sizePosition({ capital: 10000, riskFraction: 0.02, entryPrice: 100, stopPrice: 95, dailyVolatility: 0.02, horizonDays: 5 });
    expect(result.recommended.shares).toBe(Math.min(result.byStop.shares, result.byVolatility.shares));
    expect(result.byVolatility.lossFraction).toBeCloseTo(cvarFraction(0.02, 5), 10);
  });

  it('a stop a belépő fölött érvénytelen, tőkeáttételt nem számol', () => {
    expect(sizePosition({ capital: 1000, riskFraction: 0.02, entryPrice: 100, stopPrice: 120, horizonDays: 5 }).valid).toBe(false);
    const capped = sizePosition({ capital: 1000, riskFraction: 0.2, entryPrice: 100, stopPrice: 99.9, horizonDays: 1 });
    expect(capped.recommended.positionValue).toBeLessThanOrEqual(1000);
    expect(capped.warnings.join(' ')).toContain('tőkeáttételt nem számolunk');
  });

  it('volatilitás visszafejtése a 90 %-os sávból', () => {
    const sigma = 0.03;
    expect(dailyVolatilityFromBand(100 * Math.exp(-1.645 * sigma), 100 * Math.exp(1.645 * sigma), 1)).toBeCloseTo(sigma, 3);
  });
});

describe('árszint-valószínűség', () => {
  it('az érintési valószínűség és inverze konzisztens', () => {
    const level = levelForTouchProbability(0.25, 100, 0.02, 5, 'below');
    expect(probTouch(level, 100, 0.02, 5)).toBeCloseTo(0.25, 6);
  });

  it('a profilok kiütési esélye 50 / 25 / 10 %, a cél szimmetrikus', () => {
    const levels = suggestLevels(100, 0.02, 5);
    expect(levels.map((l) => Number(l.stopTouchProbability.toFixed(3)))).toEqual([0.5, 0.25, 0.1]);
    for (const level of levels) expect(level.targetTouchProbability).toBeCloseTo(level.stopTouchProbability, 6);
  });
});
