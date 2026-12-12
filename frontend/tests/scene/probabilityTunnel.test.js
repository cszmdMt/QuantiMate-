import { describe, expect, it } from 'vitest';
import { DAY_UNIT, RETURN_UNIT, probabilityTunnel } from '../../src/shared/scene/visuals/probabilityTunnel.js';

const forecast = {
  originPrice: 100,
  horizons: [
    { horizon: 5, band90: [90, 112], band50: [96, 104], median: 100 },
    { horizon: 1, band90: [96, 104], band50: [98, 102], median: 100 },
    { horizon: 21, band90: [80, 125], band50: [92, 108], median: 100 },
  ],
};

const history = [
  { lower: 95, upper: 105, realized: 101, insideBand: true },
  { lower: 96, upper: 106, realized: 108, insideBand: false },
  { lower: 97, upper: 103, realized: null, insideBand: null }, // a mai, nyitott bejegyzés
];

describe('valószínűségi alagút', () => {
  const tunnel = probabilityTunnel(forecast, history);
  const future = tunnel.slices.filter((s) => s.kind === 'future');
  const past = tunnel.slices.filter((s) => s.kind === 'history');

  it('a jövő a mai zárónál nulla szélességből indul, és naponta egy szelet a 21. napig', () => {
    expect(future[0]).toMatchObject({ day: 0, r90: 0, center: 0 });
    expect(future.map((s) => s.day)).toEqual(Array.from({ length: 22 }, (_, i) => i));
  });

  it('az ismert horizontok pontosan a sávot adják, a köztes napok interpoláltak', () => {
    const day5 = future.find((s) => s.day === 5);
    expect(day5.known).toBe(true);
    expect(day5.r90).toBeCloseTo((0.22 * RETURN_UNIT) / 2);
    expect(day5.center).toBeCloseTo(0.01 * RETURN_UNIT);
    expect(future.find((s) => s.day === 3).known).toBe(false);
    expect(future.filter((s) => s.known).map((s) => s.day)).toEqual([1, 5, 21]);
  });

  it('a jövőbeli sáv a horizontokon belül monoton tágul', () => {
    for (let i = 1; i < future.length; i += 1) expect(future[i].r90).toBeGreaterThanOrEqual(future[i - 1].r90 - 1e-9);
  });

  it('a múltbeli sávok a céldátumukon állnak, a nyitott mai bejegyzés kimarad', () => {
    expect(past.map((s) => s.day)).toEqual([-1, 0]);
    expect(past[0].x).toBeCloseTo(-DAY_UNIT);
  });

  it('a realizált ár szála jelzi, hogy a sávon belül zárt-e', () => {
    expect(tunnel.thread.map((p) => [p.day, p.inside])).toEqual([
      [-1, true],
      [0, false],
    ]);
    expect(tunnel.thread[1].y).toBeCloseTo(0.08 * RETURN_UNIT);
  });

  it('napló nélkül csak a jövőbeli kúp épül fel', () => {
    const only = probabilityTunnel(forecast, []);
    expect(only.thread).toEqual([]);
    expect(only.slices.every((s) => s.kind === 'future')).toBe(true);
    expect(only.futureDays).toBe(21);
  });
});

describe('a medián vonala', () => {
  it('a horizontokon a modell mediánja, a mai napon nulla', () => {
    const shifted = probabilityTunnel(
      { originPrice: 100, horizons: [{ horizon: 1, band90: [96, 104], band50: [98, 102], median: 101 }] },
      [],
    );
    const [today, tomorrow] = shifted.slices;
    expect(today.median).toBe(0);
    expect(tomorrow.median).toBeCloseTo(0.01 * RETURN_UNIT);
  });
});
