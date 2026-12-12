import { describe, expect, it } from 'vitest';
import { GALAXY_RING, GALAXY_SPACING, experimentGalaxies, lossRatio } from '../../src/shared/scene/visuals/experimentGalaxy.js';

const band = (key, pairs) => ({ key, pairs });
const pair = (id, v8, v85, reference) => ({ pairId: id, forecastDate: `2021-0${id}-01`, referenceLoss: reference, losses: { V8: v8, 'V8.5': v85 } });

describe('kísérleti galaxisok', () => {
  const bands = [band('price_h01', [pair(1, 1, 3, 2), pair(2, 2, null, 2)]), band('vol_h05', [pair(1, 0.5, 0.5, 1)])];
  const galaxies = experimentGalaxies(bands, ['V8', 'V8.5']);

  it('a veszteség-arány a referenciához mért', () => {
    expect(lossRatio(1, 2)).toBe(0.5);
    expect(lossRatio(1, 0)).toBeNull();
    expect(lossRatio(undefined, 2)).toBeNull();
  });

  it('sávonként egy galaxis, egymás mellett, középre igazítva', () => {
    expect(galaxies.map((g) => g.center[0])).toEqual([-GALAXY_SPACING / 2, GALAXY_SPACING / 2]);
  });

  it('a csillag távolsága a középponttól a veszteség-arány × referencia-gyűrű', () => {
    const [first] = galaxies[0].stars;
    const [cx, , cz] = galaxies[0].center;
    const distance = Math.hypot(first.position[0] - cx, first.position[2] - cz);
    expect(distance).toBeCloseTo(0.5 * GALAXY_RING);
    expect(first.beatsReference).toBe(true);
  });

  it('hiányzó veszteséghez nincs csillag', () => {
    expect(galaxies[0].stars).toHaveLength(3);
  });

  it('verziónként a referenciát verő párok aránya', () => {
    expect(galaxies[0].wins).toEqual({ V8: 0.5, 'V8.5': 0 });
    expect(galaxies[1].wins).toEqual({ V8: 1, 'V8.5': 1 });
  });

  it('a szélsőséges arány a megjelenítésben szorítva, de a valós érték megmarad', () => {
    const [extreme] = experimentGalaxies([band('x', [pair(1, 100, 1, 1)])], ['V8'])[0].stars;
    expect(extreme.ratio).toBe(100);
    expect(extreme.clamped).toBe(true);
  });
});
