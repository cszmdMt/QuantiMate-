import { describe, expect, it } from 'vitest';
import {
  NewsContext,
  NewsDriver,
  NewsHistoryEntry,
  NewsUpcomingEvent,
} from '../../src/domain/models/NewsContext.js';

describe('NewsContext domain modell', () => {
  it('teljes ok válasz esetén az isAvailable, isStale és hasElevatedRisk helyesen működik', () => {
    const ctx = new NewsContext({
      ticker: 'nvda',
      status: 'ok',
      asOf: '2026-12-11',
      generatedAt: '2026-12-11T22:00:03+00:00',
      riskLevel: 'elevated',
      tone: 'negative',
      summaryHu: 'Három friss hír jelent meg.',
      implicationHu: 'A kilengés a szokásosnál nagyobb lehet.',
      drivers: [
        {
          title: 'Export limits headline',
          source: 'yahoo',
          publishedAt: '2026-12-11T14:20:00+00:00',
          url: 'https://example.com/news',
          impact: 'negative',
        },
      ],
      upcomingEvents: [
        { type: 'earnings', date: '2026-12-25', daysUntil: 12 },
        { type: 'earnings', date: '2026-12-19', daysUntil: 6 },
      ],
      model: 'gemini-2.5-flash',
      chainOk: true,
      disclaimerHu: 'A modell ezeket a híreket nem látta.',
    });

    expect(ctx.ticker).toBe('NVDA');
    expect(ctx.isAvailable).toBe(true);
    expect(ctx.isStale).toBe(false);
    expect(ctx.hasElevatedRisk).toBe(true);
    expect(ctx.drivers).toHaveLength(1);
    expect(ctx.drivers[0]).toBeInstanceOf(NewsDriver);
    expect(ctx.drivers[0].url).toBe('https://example.com/news');
    expect(ctx.nextEarnings).toBeInstanceOf(NewsUpcomingEvent);
    expect(ctx.nextEarnings.daysUntil).toBe(6);
  });

  it('minden status értéket helyesen kezel', () => {
    const unavailable = new NewsContext({ ticker: 'NVDA', status: 'unavailable' });
    expect(unavailable.isAvailable).toBe(false);
    expect(unavailable.isStale).toBe(false);
    expect(unavailable.hasElevatedRisk).toBe(false);

    const noKey = new NewsContext({ ticker: 'NVDA', status: 'no_api_key', riskLevel: 'high' });
    expect(noKey.isAvailable).toBe(false);
    expect(noKey.hasElevatedRisk).toBe(false);

    const err = new NewsContext({ ticker: 'NVDA', status: 'error' });
    expect(err.isAvailable).toBe(false);

    const stale = new NewsContext({ ticker: 'NVDA', status: 'stale', riskLevel: 'high' });
    expect(stale.isAvailable).toBe(true);
    expect(stale.isStale).toBe(true);
    expect(stale.hasElevatedRisk).toBe(true);

    // Régi hibás / kulcs nélküli futás: a backend stale-nek jelöli, de kockázati szint nincs.
    const staleEmpty = new NewsContext({ ticker: 'NVDA', status: 'stale', asOf: '2026-12-01' });
    expect(staleEmpty.isStale).toBe(true);
    expect(staleEmpty.isAvailable).toBe(false);
    expect(staleEmpty.hasElevatedRisk).toBe(false);

    const low = new NewsContext({ ticker: 'NVDA', status: 'ok', riskLevel: 'low' });
    expect(low.hasElevatedRisk).toBe(false);

    const normal = new NewsContext({ ticker: 'NVDA', status: 'ok', riskLevel: 'normal' });
    expect(normal.hasElevatedRisk).toBe(false);
  });

  it('ismeretlen enum-értékeknél nem omlik össze, hanem unknown-ra esik vissza', () => {
    const ctx = new NewsContext({
      ticker: 'AMD',
      status: 'brand_new_status',
      riskLevel: 'extreme',
      tone: 'panicky',
      drivers: [{ title: 'X', source: 'reuters', impact: 'huge', url: 'javascript:alert(1)' }],
    });

    expect(ctx.status).toBe('unknown');
    expect(ctx.riskLevel).toBe('unknown');
    expect(ctx.tone).toBe('unknown');
    expect(ctx.isAvailable).toBe(false);
    expect(ctx.drivers[0].source).toBe('unknown');
    expect(ctx.drivers[0].impact).toBe('unknown');
    expect(ctx.drivers[0].url).toBeNull();
  });

  it('hiányzó mezőkkel is biztonságosan példányosítható', () => {
    const ctx = new NewsContext({ ticker: 'MSFT' });
    expect(ctx.status).toBe('unavailable');
    // Hiányzó lánc-ellenőrzés nem számít „ép”-nek
    expect(ctx.chainOk).toBeNull();
    expect(new NewsContext({ ticker: 'MSFT', chainOk: false }).chainOk).toBe(false);
    expect(new NewsContext({ ticker: 'MSFT', chainOk: true }).chainOk).toBe(true);
    expect(ctx.asOf).toBeNull();
    expect(ctx.riskLevel).toBeNull();
    expect(ctx.drivers).toEqual([]);
    expect(ctx.upcomingEvents).toEqual([]);
    expect(ctx.nextEarnings).toBeNull();
    expect(ctx.disclaimerHu).toBe('');
  });

  it('NewsHistoryEntry normalizálja az enumokat és jelzi a magas kockázatot', () => {
    const high = new NewsHistoryEntry({ asOf: '2026-12-11', status: 'ok', riskLevel: 'high', tone: 'negative' });
    const unknown = new NewsHistoryEntry({ asOf: '2026-12-10', status: 'weird', riskLevel: 'weird', tone: null });
    expect(high.hasElevatedRisk).toBe(true);
    expect(unknown.status).toBe('unknown');
    expect(unknown.riskLevel).toBe('unknown');
    expect(unknown.tone).toBeNull();
    expect(unknown.hasElevatedRisk).toBe(false);
  });
});
