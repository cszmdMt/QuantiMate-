import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError, ValidationError } from '../../src/core/errors/AppError.js';
import { HttpClient } from '../../src/core/http/HttpClient.js';
import { toMarketBriefing } from '../../src/services/mappers/briefingMapper.js';
import { toForecastModel } from '../../src/services/mappers/forecastMapper.js';
import { toLedgerChain } from '../../src/services/mappers/ledgerMapper.js';

const response = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (body === undefined ? '' : JSON.stringify(body)),
});

describe('HttpClient', () => {
  it('a backend hibaformátumát ApiError-rá alakítja', async () => {
    const http = new HttpClient({ baseUrl: '/api', fetchImpl: async () => response(404, { error: { code: 'not_found', message: 'nincs' } }) });
    await expect(http.get('/x')).rejects.toMatchObject({ status: 404, code: 'not_found', message: 'nincs' });
    await expect(http.get('/x')).rejects.toBeInstanceOf(ApiError);
  });

  it('hálózati hiba és a proxy 502-je: NetworkError', async () => {
    const down = new HttpClient({ baseUrl: '/api', fetchImpl: async () => { throw new TypeError('fetch failed'); } });
    await expect(down.get('/x')).rejects.toBeInstanceOf(NetworkError);
    const proxy = new HttpClient({ baseUrl: '/api', fetchImpl: async () => response(502) });
    await expect(proxy.get('/x')).rejects.toBeInstanceOf(NetworkError);
  });

  it('POST: JSON törzs és fejléc', async () => {
    let seen;
    const http = new HttpClient({ baseUrl: '/api/', fetchImpl: async (url, init) => { seen = { url, init }; return response(201, { id: 1 }); } });
    expect(await http.post('/journal/trades', { a: 1 })).toEqual({ id: 1 });
    expect(seen.url).toBe('/api/journal/trades');
    expect(seen.init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(seen.init.body)).toEqual({ a: 1 });
  });
});

describe('mapperek a backend valós formátumával', () => {
  it('forecast: kvantilisek, kalibrált és nyers sáv', () => {
    const model = toForecastModel({
      ticker: 'NVDA', origin_date: '2026-12-11', origin_price: 127.53, model_version: 'tier0', mode: 'live',
      horizons: [
        { horizon: 5, target_date: '2026-12-18', quantiles: { '0.05': 101, '0.25': 117, '0.5': 127.53, '0.75': 143, '0.95': 165 }, conformal: null },
        { horizon: 1, target_date: '2026-12-14', quantiles: { '0.05': 114, '0.25': 122, '0.5': 127.53, '0.75': 134, '0.95': 142 },
          conformal: { lower_90: 113, upper_90: 143, lower_50: 122.4, upper_50: 134.6 } },
      ],
    });
    expect(model.mode).toBe('live');
    expect(model.horizons[0].horizon).toBe(1);
    expect(model.horizons[0].band90).toEqual([113, 143]);
    expect(model.horizons[1].band90).toEqual([101, 165]);
    expect(() => toForecastModel({ horizons: [{ horizon: 1, quantiles: {} }] })).toThrow(ValidationError);
  });

  it('briefing: rezsim, becsült esemény, modell-volatilitás', () => {
    const brief = toMarketBriefing({
      ticker: 'NVDA', as_of: '2026-12-11', last_close: 127.53, model_version: 'tier0', mode: 'live',
      regime: { state: 'trend_down', label: 'Csökkenő tendencia', probability: 0.74 },
      volatility: { daily: 0.067, vs_typical: 2.93, model: { sigma: 0.0457, model: 'lgbm-har-v1', trained_until: '2026-12-11', validation_qlike: { model: 0.57, ewma: 0.71 } } },
      horizons: [{ horizon: 1, median: 127.53, lower_90: 113, upper_90: 143, lower_50: 122, upper_50: 134 }],
      events: [{ type: 'earnings', date: '2027-02-16', days_until: 67, source: 'estimate' }],
    });
    expect(brief.regimeInfo.label).toBe('CSÖKKENŐ SZAKASZ');
    expect(brief.nextEarnings.source).toBe('estimate');
    expect(brief.volatility.model.validation.model).toBe(0.57);
  });

  it('ledger: módok, élő/visszamenőleges lefedettség, friss riasztás, QLIKE', () => {
    const chain = toLedgerChain({
      chain: { valid: true, records: 977, broken_at: null, reason: null },
      coverage: null,
      coverage_retro: { nominal: 0.9, realized: 250, coverage: 0.884, ci: [0.838, 0.918] },
      drift: { psi: 0.124, cusum: [0, 6], alarm_at: 1, alarm_count: 1, alarm_recent: true, threshold: 5 },
      entries: [
        { timestamp: 't', ticker: 'NVDA', mode: 'backfill', origin_date: '2026-12-10', target_date: '2026-12-11', median: 125.57, lower: 112, upper: 141, nominal: 0.9, realized: 127.53, hash: 'a', prev_hash: '0' },
        { timestamp: 't', ticker: 'NVDA', mode: 'live', origin_date: '2026-12-11', target_date: '2026-12-14', median: 127.53, lower: 113, upper: 143, nominal: 0.9, realized: null, hash: 'b', prev_hash: 'a' },
      ],
      volatility_evaluation: { n: 0, qlike_model: null, qlike_ewma: null, model_better_share: null },
    });
    expect(chain.hasLiveCoverage).toBe(false);
    expect(chain.coverageRetro.rate).toBe(0.884);
    expect(chain.hasCusumAlarm).toBe(true);
    expect(chain.entries[1].modeLabel).toBe('élő');
    expect(chain.lastBandBreach).toBe(false);
    expect(chain.volatilityWinner).toBeNull();
  });
});
