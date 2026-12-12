import { describe, expect, it } from 'vitest';
import { FORCE_MAX_LENGTH, aggregateForces, forceField } from '../../src/shared/scene/visuals/forceField.js';

const drivers = [
  { feature: 'days_to_earnings', group: 'earnings', importance: 0.3, direction: 'up' },
  { feature: 'eps_surprise', group: 'earnings', importance: 0.1, direction: 'up' },
  { feature: 'rv_5d', group: 'baseline', importance: 0.4, direction: 'down' },
  { feature: 'noise', group: 'insider', importance: -0.05, direction: 'up' },
];

describe('magyarázat erőtere', () => {
  it('csoportonként összegzi a fontosságot, a negatívat elhagyja, részesedésre normál', () => {
    const forces = aggregateForces(drivers);
    expect(forces.map((f) => f.group)).toEqual(['earnings', 'baseline']);
    expect(forces[0].share).toBeCloseTo(0.5);
    expect(forces.reduce((sum, f) => sum + f.share, 0)).toBeCloseTo(1);
  });

  it('a növelők felülről, a csökkentők alulról hatnak', () => {
    const field = forceField(drivers);
    const up = field.find((f) => f.direction === 'up');
    const down = field.find((f) => f.direction === 'down');
    expect(up.origin[1]).toBeGreaterThan(0);
    expect(down.origin[1]).toBeLessThan(0);
  });

  it('a legerősebb erő a leghosszabb, a hossz a mag távolsága', () => {
    const field = forceField(drivers);
    expect(field[0].length).toBeCloseTo(FORCE_MAX_LENGTH);
    for (const force of field) expect(Math.hypot(...force.origin)).toBeCloseTo(force.length);
  });

  it('üres magyarázatra üres erőtér', () => {
    expect(forceField([])).toEqual([]);
  });
});
