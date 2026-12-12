import { describe, expect, it } from 'vitest';
import { RIBBON_BASE_WIDTH, RIBBON_DRAWDOWN_WIDTH, RIBBON_HEIGHT, RIBBON_LENGTH, drawdowns, equityRibbon } from '../../src/shared/scene/visuals/equityRibbon.js';

const series = (values) => values.map((value, i) => ({ date: `2021-01-${String(i + 1).padStart(2, '0')}`, value }));

describe('tőkegörbe-szalag', () => {
  it('a visszaesés az addigi csúcshoz mért', () => {
    expect(drawdowns([1, 2, 1, 3])).toEqual([0, 0, -0.5, 0]);
  });

  it('az idő a teljes hosszon egyenletes, középre igazítva', () => {
    const ribbon = equityRibbon(series([1, 1.1, 1.2]));
    expect(ribbon.points.map((p) => p.x)).toEqual([-RIBBON_LENGTH / 2, 0, RIBBON_LENGTH / 2]);
  });

  it('log-skála: a tartomány alja és teteje a magasság két széle', () => {
    const ribbon = equityRibbon(series([1, 2, 4]));
    expect(ribbon.points[0].y).toBeCloseTo(-RIBBON_HEIGHT / 2);
    expect(ribbon.points[1].y).toBeCloseTo(0); // a duplázás félúton van
    expect(ribbon.points[2].y).toBeCloseTo(RIBBON_HEIGHT / 2);
  });

  it('a szalag a legnagyobb visszaesésnél a legszélesebb', () => {
    const ribbon = equityRibbon(series([1, 2, 1, 1.5]));
    expect(ribbon.maxDrawdown).toBeCloseTo(-0.5);
    expect(ribbon.points[2].width).toBeCloseTo(RIBBON_BASE_WIDTH + RIBBON_DRAWDOWN_WIDTH);
    expect(ribbon.points[0].width).toBeCloseTo(RIBBON_BASE_WIDTH);
  });

  it('a benchmark ugyanazon a log-skálán, a hiányos görbe üres', () => {
    const ribbon = equityRibbon(series([1, 2]), series([1, 4]));
    expect(ribbon.benchmark[1].y).toBeCloseTo(RIBBON_HEIGHT / 2);
    expect(equityRibbon(series([1])).points).toEqual([]);
    expect(equityRibbon(series([1, -1])).points).toEqual([]);
  });
});
