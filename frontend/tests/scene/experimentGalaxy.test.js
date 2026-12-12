import { describe, expect, it } from 'vitest';
import { GALAXY_COLUMNS, GALAXY_RING, GALAXY_SPACING, experimentGalaxies, radialStretch, relativeLoss } from '../../src/shared/scene/visuals/experimentGalaxy.js';

const band = (key, pairs) => ({ key, pairs });
const pair = (id, v8, v85, reference) => ({ pairId: id, forecastDate: `2021-0${id}-01`, referenceLoss: reference, losses: { V8: v8, 'V8.5': v85 } });

describe('kísérleti galaxisok', () => {
  const bands = [band('price_h01', [pair(1, 1, 4, 2), pair(2, 2, null, 2)]), band('vol_h05', [pair(1, 0.5, 0.5, 1)])];
  const galaxies = experimentGalaxies(bands, ['V8', 'V8.5']);

  it('a relatív eltérés pozitív veszteségnél loss/ref − 1, negatívnál is helyes irányú', () => {
    expect(relativeLoss(1, 2)).toBe(-0.5);
    expect(relativeLoss(-6.66, -6.8)).toBeCloseTo(0.14 / 6.8); // nagyobb veszteség → rosszabb
    expect(relativeLoss(-6.9, -6.8)).toBeLessThan(0);
    expect(relativeLoss(1, 0)).toBeNull();
    expect(relativeLoss(undefined, 2)).toBeNull();
  });

  it('apró eltéréseknél a sugárirányú skála nyújtott, nagyoknál nem', () => {
    expect(radialStretch([0.01, -0.02])).toBeCloseTo(30);
    expect(radialStretch([0.5, -1])).toBe(1);
    expect(radialStretch([])).toBe(1);
  });

  it('sávonként egy galaxis, egymás mellett, középre igazítva', () => {
    expect(galaxies.map((g) => g.center[0])).toEqual([-GALAXY_SPACING / 2, GALAXY_SPACING / 2]);
  });

  it('sok sávnál rácsba rendeződnek', () => {
    const many = experimentGalaxies(Array.from({ length: 6 }, (_, i) => band(`b${i}`, [pair(1, 1, 1, 1)])), ['V8']);
    const rows = new Set(many.map((g) => g.center[2]));
    expect(rows.size).toBe(Math.ceil(6 / GALAXY_COLUMNS));
    expect(many[0].center[0] + many[GALAXY_COLUMNS - 1].center[0]).toBeCloseTo(0);
  });

  it('a csillag távolsága a középponttól (1 + relatív eltérés) × referencia-gyűrű', () => {
    const [first] = galaxies[0].stars;
    const [cx, , cz] = galaxies[0].center;
    const distance = Math.hypot(first.position[0] - cx, first.position[2] - cz);
    expect(galaxies[0].stretch).toBe(1);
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
    expect(extreme.relative).toBe(99);
    expect(extreme.clamped).toBe(true);
  });
});
