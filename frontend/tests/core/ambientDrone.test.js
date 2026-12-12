import { describe, expect, it, vi } from 'vitest';
import { AmbientDrone, ambientParams } from '../../src/core/sound/AmbientDrone.js';

function fakeContext() {
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), setTargetAtTime: vi.fn() });
  const ctx = {
    nodes: [],
    currentTime: 3,
    createOscillator: () => node('osc'),
    createGain: () => node('gain'),
    createBiquadFilter: () => node('filter'),
  };
  function node(kind) {
    const n = { kind, connect: vi.fn((target) => target), start: vi.fn(), stop: vi.fn(), frequency: param(), gain: param(), Q: param(), detune: param() };
    ctx.nodes.push(n);
    return n;
  }
  return ctx;
}

describe('háttér-ambient', () => {
  it('a nyugtalanság világosabb, gyorsabb és elhangoltabb zúgást ad', () => {
    const calm = ambientParams({ unrest: 0 });
    const tense = ambientParams({ unrest: 1 });
    for (const key of ['cutoff', 'detune', 'gain', 'lfoRate', 'lfoDepth']) expect(tense[key], key).toBeGreaterThan(calm[key]);
  });

  it('ismeretlen vagy szélső bemenetet a nyugodt és a feszült határ közé szorít', () => {
    expect(ambientParams()).toEqual(ambientParams({ unrest: 0 }));
    expect(ambientParams({ unrest: Number.NaN })).toEqual(ambientParams({ unrest: 0 }));
    expect(ambientParams({ unrest: 7 })).toEqual(ambientParams({ unrest: 1 }));
  });

  it('elindul a kimeneten, átúszik az új hangulatba, és leáll', () => {
    const ctx = fakeContext();
    const output = { kind: 'master' };
    const drone = new AmbientDrone(ctx, output);
    drone.start({ unrest: 0 });
    expect(drone.running).toBe(true);
    const sources = ctx.nodes.filter((n) => n.kind === 'osc');
    expect(sources.length).toBeGreaterThan(1);
    for (const source of sources) expect(source.start).toHaveBeenCalled();
    expect(ctx.nodes.some((n) => n.connect.mock.calls.some(([target]) => target === output))).toBe(true);

    const filter = ctx.nodes.find((n) => n.kind === 'filter');
    drone.setMood({ unrest: 1 });
    expect(filter.frequency.setTargetAtTime).toHaveBeenCalledWith(ambientParams({ unrest: 1 }).cutoff, 3, expect.any(Number));

    drone.start({ unrest: 0 });
    expect(ctx.nodes.filter((n) => n.kind === 'osc')).toHaveLength(sources.length);

    drone.stop();
    expect(drone.running).toBe(false);
    for (const source of sources) expect(source.stop).toHaveBeenCalled();
    drone.stop();
    drone.setMood({ unrest: 0.5 });
  });
});
