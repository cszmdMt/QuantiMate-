import { describe, expect, it } from 'vitest';
import { WarpDirector } from '../../src/shared/scene/postfx/WarpDirector.js';

function run(director, seconds, step = 1 / 60) {
  let state;
  for (let t = 0; t < seconds; t += step) state = director.update(step);
  return state;
}

describe('WarpDirector', () => {
  it('az ugrás fel-le ível: középen a csúcs, a végén nulla', async () => {
    const director = new WarpDirector();
    const done = director.jump({ peak: 2, duration: 1, center: { x: 0.2, y: 0.7 } });
    const mid = run(director, 0.5);
    expect(mid.strength).toBeGreaterThan(1.9);
    expect(mid.center).toEqual({ x: 0.2, y: 0.7 });
    const end = run(director, 0.6);
    expect(end.strength).toBe(0);
    expect(director.active).toBe(false);
    await expect(done).resolves.toBeUndefined();
  });

  it('egyszerre futó ugrásoknál a legerősebb számít', () => {
    const director = new WarpDirector();
    director.jump({ peak: 0.5, duration: 1 });
    director.jump({ peak: 1.5, duration: 1, center: { x: 0.9, y: 0.1 } });
    const state = run(director, 0.5);
    expect(state.strength).toBeGreaterThan(1.4);
    expect(state.center).toEqual({ x: 0.9, y: 0.1 });
  });

  it('kikapcsolva az ugrás azonnal teljesül, hatás nélkül', async () => {
    const director = new WarpDirector();
    director.setEnabled(false);
    await director.jump({ peak: 3 });
    expect(run(director, 0.3).strength).toBe(0);
  });

  it('a szemcse lassan követi a célt, és visszamegy nullára', () => {
    const director = new WarpDirector();
    director.setGrain(0.6);
    const early = run(director, 0.1).grain;
    const settled = run(director, 3).grain;
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(settled);
    expect(settled).toBeCloseTo(0.6, 2);
    director.setGrain(0);
    expect(run(director, 6).grain).toBe(0);
  });
});
