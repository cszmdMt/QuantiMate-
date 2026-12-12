import { describe, expect, it } from 'vitest';
import { NEUTRAL_MOOD, blendMood, sceneMood } from '../../src/domain/policies/SceneMood.js';

describe('a háttér hangulata', () => {
  it('ismeretlen bemenetre semleges', () => {
    expect(sceneMood()).toBe(NEUTRAL_MOOD);
    expect(sceneMood({ regime: 'nincs-ilyen', vsTypical: Number.NaN })).toBe(NEUTRAL_MOOD);
  });

  it('turbulens piac gyorsabb, ragyogóbb és feszült', () => {
    const tense = sceneMood({ regime: 'turbulent', vsTypical: 2 });
    const calm = sceneMood({ regime: 'calm', vsTypical: 0.8 });
    expect(tense.tempo).toBeGreaterThan(calm.tempo);
    expect(tense.glow).toBeGreaterThan(calm.glow);
    expect(tense.tone).toBe('tense');
    expect(calm.tone).toBe('calm');
  });

  it('rezsim nélkül a megszokotthoz mért ingadozás dönt', () => {
    expect(sceneMood({ vsTypical: 1 }).unrest).toBeCloseTo(0.25);
    expect(sceneMood({ vsTypical: 3 }).unrest).toBe(1);
  });

  it('alacsony bizalom több szemcsét ad, a tempót nem változtatja', () => {
    const low = sceneMood({ vsTypical: 1, trust: 'low' });
    const high = sceneMood({ vsTypical: 1, trust: 'high' });
    expect(low.grain).toBeGreaterThan(high.grain);
    expect(low.tempo).toBe(high.tempo);
    expect(sceneMood({ trust: 'low' }).tempo).toBe(0.75);
  });

  it('a keverés két hangulat között folytonos', () => {
    const a = sceneMood({ regime: 'calm' });
    const b = sceneMood({ regime: 'turbulent' });
    expect(blendMood(a, b, 0).tempo).toBe(a.tempo);
    expect(blendMood(a, b, 1).tempo).toBe(b.tempo);
    expect(blendMood(a, b, 0.5).tempo).toBeCloseTo((a.tempo + b.tempo) / 2);
  });
});
