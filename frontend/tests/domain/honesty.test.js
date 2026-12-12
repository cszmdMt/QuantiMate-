import { describe, expect, it } from 'vitest';
import { BandCalibration, CalibrationReport, Coverage } from '../../src/domain/models/CalibrationReport.js';
import { LedgerChain } from '../../src/domain/models/LedgerChain.js';
import { BriefingHorizon, MarketBriefing } from '../../src/domain/models/MarketBriefing.js';
import { narrateBriefing } from '../../src/domain/policies/BriefingNarrative.js';
import { assessTrust } from '../../src/domain/policies/TrustPolicy.js';

const honestCoverage = new Coverage({ nominal: 0.9, pairs: 30, rate: 0.9, ciLow: 0.74, ciHigh: 0.97, honest: true });
const calibration = new CalibrationReport({
  runId: 'test2',
  bands: [1, 5, 21].map(
    (horizon) =>
      new BandCalibration({ key: `price_h${horizon}`, target: 'price', horizon, versions: [{ version: 'V8.5', calibrated90: honestCoverage }] }),
  ),
});

function ledger(overrides = {}) {
  return new LedgerChain({
    integrity: { valid: true, records: 10, brokenAt: null, reason: null },
    coverage: null,
    coverageRetro: { nominal: 0.9, realized: 250, rate: 0.884, ci: [0.84, 0.92] },
    drift: { psi: 0.05, cusum: [], alarmAt: null, alarmCount: 0, alarmRecent: false, threshold: 5 },
    entries: [],
    ...overrides,
  });
}

describe('bizalmi szabály', () => {
  it('élő napló nélkül legfeljebb ÓVATOSAN', () => {
    expect(assessTrust({ calibration }).level).toBe('medium');
  });

  it('élő visszamérés nélkül sem lehet MEGBÍZHATÓ, és ezt meg is indokolja', () => {
    const result = assessTrust({ calibration, ledger: ledger() });
    expect(result.level).toBe('medium');
    expect(result.reasons.map((r) => r.text).join(' ')).toContain('Élő visszamérés még nincs');
  });

  it('sérült lánc vagy friss drift-riasztás: ne hagyatkozz rá', () => {
    expect(assessTrust({ calibration, ledger: ledger({ integrity: { valid: false, records: 3, brokenAt: 1, reason: 'x' } }) }).level).toBe('low');
    const drifting = ledger({ drift: { psi: 0.05, cusum: [6], alarmAt: 0, alarmCount: 1, alarmRecent: true, threshold: 5 } });
    expect(assessTrust({ calibration, ledger: drifting }).level).toBe('low');
  });

  it('egy régi, már lecsengett riasztás nem rontja el az ítéletet', () => {
    const calmed = ledger({ drift: { psi: 0.05, cusum: [0], alarmAt: 0, alarmCount: 1, alarmRecent: false, threshold: 5 } });
    expect(assessTrust({ calibration, ledger: calmed }).level).toBe('medium');
  });
});

function briefing(extra = {}) {
  return new MarketBriefing({
    ticker: 'NVDA',
    asOf: '2026-12-11',
    lastClose: 127.53,
    modelVersion: 'tier0',
    regime: null,
    volatility: { daily: 0.067, vsTypical: 2.9, model: null },
    horizons: [1, 5, 21].map((horizon) => new BriefingHorizon({ horizon, median: 127.53, lower90: 110, upper90: 145, lower50: 120, upper50: 135 })),
    events: [],
    ...extra,
  });
}

describe('összefoglaló narratíva', () => {
  it('tartományról beszél, irányt nem állít', () => {
    const { headline, sentences } = narrateBriefing(briefing());
    expect(headline).toContain('90 % eséllyel');
    expect(headline).toContain('jóval mozgalmasabban');
    const all = [headline, ...sentences.map((s) => s.text)].join(' ').toLowerCase();
    expect(all).not.toMatch(/emelkedni fog|esni fog|vegyél|adj el/);
    expect(all).toContain('irányt nem');
  });

  it('a tendencia-rezsimet statisztikai csoportként, a becsült dátumot becslésként írja le', () => {
    const { sentences } = narrateBriefing(
      briefing({
        regime: { state: 'trend_down', label: 'Csökkenő tendencia', probability: 0.74 },
        events: [{ type: 'earnings', date: '2027-02-16', daysUntil: 67, source: 'estimate' }],
      }),
    );
    const text = sentences.map((s) => s.text).join(' ');
    expect(sentences.map((s) => s.topic)).toEqual(['range', 'regime', 'earnings', 'disclaimer']);
    expect(text).toContain('statisztikai csoport, nem irányjóslat');
    expect(text).toContain('becslés szerint 2027-02-16 körül');
  });

  it('a LightGBM-becslésnél jelzi, hogy élő bizonyíték még nincs', () => {
    const { sentences } = narrateBriefing(
      briefing({ volatility: { daily: 0.067, vsTypical: 2.9, model: { sigma: 0.0457, validation: { model: 0.57, ewma: 0.71 } } } }),
    );
    const text = sentences.map((s) => s.text).join(' ');
    expect(text).toContain('4.6 %');
    expect(text).toContain('élő bizonyíték még nincs');
  });
});

describe('bizalom közzétett teszt nélkül (pl. AMD)', () => {
  it('jó visszamenőleges napló: ÓVATOSAN; kevés vagy rossz napló: NINCS ELÉG ADAT', () => {
    expect(assessTrust({ calibration: null, ledger: ledger() }).level).toBe('medium');
    const thin = ledger({ coverageRetro: { nominal: 0.9, realized: 20, rate: 0.9, ci: [0.7, 0.97] } });
    expect(assessTrust({ calibration: null, ledger: thin }).level).toBe('unknown');
    const off = ledger({ coverageRetro: { nominal: 0.9, realized: 250, rate: 0.78, ci: [0.72, 0.83] } });
    expect(assessTrust({ calibration: null, ledger: off }).level).toBe('unknown');
  });
});
