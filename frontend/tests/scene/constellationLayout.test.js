import { describe, expect, it } from 'vitest';
import { CONSTELLATION_MAX_STARS, constellationLayout } from '../../src/shared/scene/constellationLayout.js';

describe('csillagkép-elrendezés', () => {
  it('determinisztikus: ugyanaz a mag ugyanazt adja, más mag mást', () => {
    expect(constellationLayout(42)).toEqual(constellationLayout(42));
    expect(constellationLayout(42)).not.toEqual(constellationLayout(43));
  });

  it.each([1, 7, 123456, 4294967295])('összefüggő fa a megengedett méretben (mag: %i)', (seed) => {
    const { points, edges, brightness } = constellationLayout(seed);
    expect(points.length).toBeGreaterThanOrEqual(7);
    expect(points.length).toBeLessThanOrEqual(CONSTELLATION_MAX_STARS);
    expect(brightness).toHaveLength(points.length);
    // n csúcs, n-1 él, minden él érvényes indexekre mutat → összefüggő fa
    expect(edges).toHaveLength(points.length - 1);
    for (const [a, b] of edges) {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThan(points.length);
    }
  });

  it('a háttér felső felén, mélyen hátul helyezkedik el', () => {
    for (const [, y, z] of constellationLayout(99).points) {
      expect(y).toBeGreaterThanOrEqual(15);
      expect(y).toBeLessThanOrEqual(175);
      expect(z).toBeLessThan(-300);
    }
  });
});
