import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/core/errors/AppError.js';
import { HttpClient } from '../../src/core/http/HttpClient.js';
import { NewsContext, NewsHistoryEntry } from '../../src/domain/models/NewsContext.js';
import { toNewsContext, toNewsHistory } from '../../src/services/mappers/newsContextMapper.js';
import { NewsContextService } from '../../src/services/NewsContextService.js';
import { createServiceContainer } from '../../src/services/ServiceContainer.js';

describe('newsContextMapper', () => {
  it('teljes ok választ domain modellé alakít', () => {
    const ctx = toNewsContext({
      ticker: 'NVDA',
      status: 'ok',
      as_of: '2026-12-11',
      generated_at: '2026-12-11T22:00:03+00:00',
      risk_level: 'elevated',
      tone: 'negative',
      summary_hu: 'Az elmúlt két napban három negatív hír jelent meg.',
      implication_hu: 'A következő napokban a kilengés a szokásosnál nagyobb lehet.',
      drivers: [
        {
          title: 'US weighs new export limits on AI chips',
          source: 'yahoo',
          published_at: '2026-12-11T14:20:00+00:00',
          url: 'https://finance.yahoo.com/news/1',
          impact: 'negative',
        },
        {
          title: 'Form 8-K Current Report',
          source: 'sec',
          published_at: '2026-12-11T10:00:00+00:00',
          url: null,
          impact: 'neutral',
        },
      ],
      upcoming_events: [{ type: 'earnings', date: '2026-12-19', days_until: 6 }],
      model: 'gemini-2.5-flash',
      chain_ok: true,
      disclaimer_hu: 'A modell ezeket a híreket nem látta. Ez tájékoztatás, nem befektetési tanács.',
    });

    expect(ctx).toBeInstanceOf(NewsContext);
    expect(ctx.ticker).toBe('NVDA');
    expect(ctx.isAvailable).toBe(true);
    expect(ctx.hasElevatedRisk).toBe(true);
    expect(ctx.drivers).toHaveLength(2);
    expect(ctx.drivers[0].source).toBe('yahoo');
    expect(ctx.drivers[1].source).toBe('sec');
    expect(ctx.drivers[1].url).toBeNull();
    expect(ctx.nextEarnings.daysUntil).toBe(6);
    expect(ctx.model).toBe('gemini-2.5-flash');
    expect(ctx.chainOk).toBe(true);
  });

  it('unavailable választ és null mezőket, üres listákat tisztán kezel', () => {
    const ctx = toNewsContext({
      ticker: 'AMD',
      status: 'unavailable',
      as_of: null,
      generated_at: null,
      risk_level: null,
      tone: null,
      summary_hu: null,
      implication_hu: null,
      drivers: [],
      upcoming_events: [],
      model: null,
      chain_ok: true,
      disclaimer_hu: 'A modell ezeket a híreket nem látta.',
    });

    expect(ctx.isAvailable).toBe(false);
    expect(ctx.riskLevel).toBeNull();
    expect(ctx.tone).toBeNull();
    expect(ctx.drivers).toEqual([]);
    expect(ctx.upcomingEvents).toEqual([]);
  });

  it('a chain_ok csak logikai értékként fogadható el, hiányzó vagy hibás érték: nem ismert (null)', () => {
    expect(toNewsContext({ ticker: 'NVDA', status: 'ok' }).chainOk).toBeNull();
    expect(toNewsContext({ ticker: 'NVDA', status: 'ok', chain_ok: 'true' }).chainOk).toBeNull();
    expect(toNewsContext({ ticker: 'NVDA', status: 'ok', chain_ok: false }).chainOk).toBe(false);
    expect(toNewsContext({ ticker: 'NVDA', status: 'ok', chain_ok: true }).chainOk).toBe(true);
  });

  it('érvénytelen JSON esetén ValidationError-t dob', () => {
    expect(() => toNewsContext(null)).toThrow(ValidationError);
    expect(() => toNewsContext({})).toThrow(ValidationError);
    expect(() => toNewsHistory({ not: 'array' })).toThrow(ValidationError);
  });

  it('history sorrend: legrégebbi elöl marad és rendeződik', () => {
    const items = toNewsHistory([
      { as_of: '2026-12-11', status: 'ok', risk_level: 'elevated', tone: 'negative' },
      { as_of: '2026-12-09', status: 'ok', risk_level: 'low', tone: 'positive' },
      { as_of: '2026-12-10', status: 'ok', risk_level: 'normal', tone: 'neutral' },
    ]);

    expect(items).toHaveLength(3);
    expect(items[0]).toBeInstanceOf(NewsHistoryEntry);
    expect(items.map((x) => x.asOf)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11']);
    expect(items[2].riskLevel).toBe('elevated');
  });

  it('NewsContextService és ServiceContainer a megfelelő végpontokat hívja', async () => {
    const urls = [];
    const http = new HttpClient({
      baseUrl: '/api/v1',
      fetchImpl: async (url) => {
        urls.push(url);
        const body = url.includes('/history')
          ? [{ as_of: '2026-12-10', status: 'ok', risk_level: 'normal', tone: 'neutral' }]
          : { ticker: 'NVDA', status: 'unavailable', drivers: [], upcoming_events: [], disclaimer_hu: 'x' };
        return { ok: true, status: 200, text: async () => JSON.stringify(body) };
      },
    });

    const container = createServiceContainer({ httpClient: http });
    expect(container.newsContext).toBeInstanceOf(NewsContextService);

    const ctx = await container.newsContext.getContext('NVDA');
    const hist = await container.newsContext.getHistory('NVDA', { limit: 60 });

    expect(ctx.status).toBe('unavailable');
    expect(hist).toHaveLength(1);
    expect(urls).toEqual(['/api/v1/news-context/NVDA', '/api/v1/news-context/NVDA/history?limit=60']);
  });
});
