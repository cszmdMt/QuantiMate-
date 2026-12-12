import { describe, expect, it } from 'vitest';
import { TERRAIN_HEIGHT, dailyEquivalent, regimeSpans, volatilityTerrain } from '../../src/shared/scene/visuals/volatilityTerrain.js';

const surface = {
  horizons: [1, 4],
  days: [
    { sigma: [0.02, 0.04], regime: null },
    { sigma: [0.04, 0.06], regime: { state: 'calm', label: 'Nyugodt' } },
    { sigma: [0.01, null], regime: { state: 'calm', label: 'Nyugodt' } },
  ],
};

describe('volatilitás-terep', () => {
  it('a napi egyenértékű sigma a horizont gyökével osztott érték', () => {
    expect(dailyEquivalent(0.04, 4)).toBeCloseTo(0.02);
    expect(dailyEquivalent(null, 4)).toBeNaN();
  });

  it('a rögzített horizontok közé simító sorok kerülnek', () => {
    const terrain = volatilityTerrain(surface, { subdivisions: 2 });
    expect(terrain.rows.map((r) => r.known)).toEqual([true, false, false, true]);
    expect(terrain.rows.map((r) => r.horizon)).toEqual([1, null, null, 4]);
    expect(terrain.rows[0].z + terrain.rows[3].z).toBeCloseTo(0);
  });

  it('a legmagasabb pont a legnagyobb napi egyenértékű sigma', () => {
    const terrain = volatilityTerrain(surface, { subdivisions: 0 });
    expect(terrain.peak).toBeCloseTo(0.04);
    expect(terrain.heights[1]).toBeCloseTo(TERRAIN_HEIGHT);
    expect(terrain.levels[0]).toBeCloseTo(0.5);
  });

  it('a hiányzó érték lyuk marad, a köztes sorokban is', () => {
    const terrain = volatilityTerrain(surface, { subdivisions: 1 });
    const cell = (row, col) => terrain.heights[row * terrain.columns + col];
    expect(cell(2, 2)).toBeNaN();
    expect(cell(1, 2)).toBeNaN();
    expect(cell(1, 0)).not.toBeNaN();
  });

  it('a rezsimek összefüggő szakaszokká állnak össze', () => {
    expect(regimeSpans(surface.days)).toEqual([{ state: 'calm', label: 'Nyugodt', from: 1, to: 2 }]);
    expect(regimeSpans([{ regime: null }])).toEqual([]);
  });
});
