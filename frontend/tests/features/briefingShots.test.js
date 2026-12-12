import { describe, expect, it } from 'vitest';
import { BriefingHorizon, MarketBriefing } from '../../src/domain/models/MarketBriefing.js';
import { TOPIC_CLUSTERS, briefingShots, holdFor } from '../../src/features/briefing/cinema/briefingShots.js';

const briefing = new MarketBriefing({
  ticker: 'NVDA',
  asOf: '2026-12-11',
  lastClose: 180,
  regime: { state: 'turbulent', label: 'Turbulens', probability: 0.6 },
  volatility: { daily: 0.03, vsTypical: 1.6, model: null },
  horizons: [1, 5].map((h) => new BriefingHorizon({ horizon: h, median: 180, lower90: 170, upper90: 190, lower50: 175, upper50: 185 })),
  events: [],
});

describe('a napi összefoglaló „mozija”', () => {
  const shots = briefingShots(briefing);

  it('a főmondattal kezd, és minden mondat a témája fürtjénél jelenik meg', () => {
    expect(shots[0].topic).toBe('headline');
    expect(shots.map((s) => s.cluster)).toEqual(['forecast', 'forecast', 'regimes', 'ledger']);
    for (const shot of shots.slice(1)) expect(shot.cluster).toBe(TOPIC_CLUSTERS[shot.topic]);
  });

  it('a szöveg pontosan az oldal narratívája (nincs új állítás)', () => {
    expect(shots[0].caption).toContain('90 % eséllyel');
    expect(shots.at(-1).caption).toContain('irányt nem');
  });

  it('a kitartás a szöveg hosszához igazodik, korlátok között', () => {
    expect(holdFor('rövid')).toBe(2.6);
    expect(holdFor('x'.repeat(1000))).toBe(7);
  });
});
