import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DISCLAIMER,
  disclaimerBody,
  formatUpcomingEvent,
  impactMeta,
  MODEL_BLIND_WARNING,
  NETWORK_UNAVAILABLE_MESSAGE,
  NEWS_IMPACT_META,
  NEWS_RISK_LEVEL_META,
  NEWS_SOURCE_META,
  NEWS_STATUS_META,
  NEWS_TONE_META,
  riskLevelMeta,
  sourceMeta,
  statusMeta,
  toneMeta,
} from '../../src/domain/policies/NewsRiskPolicy.js';

describe('NewsRiskPolicy', () => {
  it('minden kockázati szinthez ad feliratot, ikont és súlyosságot', () => {
    expect(riskLevelMeta('low')).toMatchObject({ label: 'Alacsony', severity: 'ok' });
    expect(riskLevelMeta('normal')).toMatchObject({ label: 'Szokásos', severity: 'none' });
    expect(riskLevelMeta('elevated')).toMatchObject({ label: 'Emelkedett', severity: 'watch' });
    expect(riskLevelMeta('high')).toMatchObject({ label: 'Magas', severity: 'alert' });
    expect(riskLevelMeta('anything_else')).toMatchObject({ label: 'Ismeretlen', severity: 'none' });
    expect(riskLevelMeta(null).icon).toBeTruthy();
  });

  it('minden hangnem-, hatás- és forrásértéket kezel', () => {
    expect(toneMeta('negative').label).toBe('Negatív');
    expect(toneMeta('neutral').label).toBe('Semleges');
    expect(toneMeta('positive').label).toBe('Pozitív');
    expect(toneMeta('mixed').label).toBe('Vegyes');
    expect(toneMeta('other').label).toBe('Ismeretlen');

    expect(impactMeta('negative').severity).toBe('alert');
    expect(impactMeta('neutral').severity).toBe('none');
    expect(impactMeta('positive').severity).toBe('ok');
    expect(impactMeta(undefined).label).toBe('Ismeretlen hatás');

    expect(sourceMeta('yahoo').label).toBe('Yahoo Finance');
    expect(sourceMeta('sec').label).toBe('SEC-bejelentés');
    expect(sourceMeta('unknown').label).toBe('Ismeretlen forrás');
  });

  it('minden státuszhoz a megfelelő tájékoztató szöveget adja', () => {
    expect(statusMeta('unavailable').message).toBe('Még nincs hírértékelés erre a napra.');
    expect(statusMeta('no_api_key').message).toContain('Gemini API-kulcs');
    expect(statusMeta('error').message).toBe('A legutóbbi hírelemzés nem sikerült.');
    expect(statusMeta('stale', '2026-12-01').message).toBe(
      'Az utolsó hírelemzés régebbi (2026-12-01) — lehet, hogy elavult.',
    );
    expect(statusMeta('stale').message).toContain('elavult');
    expect(statusMeta('unknown').message).toBe(NETWORK_UNAVAILABLE_MESSAGE);
  });

  it('közelgő eseményeket köznyelven formázza', () => {
    expect(formatUpcomingEvent({ type: 'earnings', date: '2026-12-19', daysUntil: 6 })).toBe(
      'Gyorsjelentés 6 nap múlva (2026-12-19)',
    );
    expect(formatUpcomingEvent({ type: 'earnings', date: '2026-12-12', daysUntil: 1 })).toBe(
      'Gyorsjelentés holnap (2026-12-12)',
    );
    expect(formatUpcomingEvent({ type: 'earnings', date: '2026-12-11', daysUntil: 0 })).toBe(
      'Gyorsjelentés ma (2026-12-11)',
    );
    expect(formatUpcomingEvent(null)).toBeNull();
  });

  it('disclaimerBody levágja a külön kiírt figyelmeztetést, így az nem ismétlődik', () => {
    const full = 'A modell ezeket a híreket nem látta. Ez tájékoztatás, nem befektetési tanács.';
    expect(disclaimerBody(full)).toBe('Ez tájékoztatás, nem befektetési tanács.');
    expect(disclaimerBody(`  ${full}  `)).toBe('Ez tájékoztatás, nem befektetési tanács.');
    expect(`${MODEL_BLIND_WARNING} ${disclaimerBody(full)}`.match(/nem látta/g)).toHaveLength(1);
  });

  it('disclaimerBody üres, hiányzó vagy csak figyelmeztetésből álló szövegnél az alapnyilatkozatot adja', () => {
    expect(disclaimerBody('')).toBe(DEFAULT_DISCLAIMER);
    expect(disclaimerBody(null)).toBe(DEFAULT_DISCLAIMER);
    expect(disclaimerBody(undefined)).toBe(DEFAULT_DISCLAIMER);
    expect(disclaimerBody('A modell ezeket a híreket nem látta.')).toBe(DEFAULT_DISCLAIMER);
    expect(disclaimerBody('Saját nyilatkozat.')).toBe('Saját nyilatkozat.');
  });

  it('a policy szövegei közt sehol nincs irányt jelző vagy tanácsadó kifejezés', () => {
    const collectStrings = (obj) =>
      Object.values(obj).flatMap((v) =>
        typeof v === 'string' ? [v] : v && typeof v === 'object' ? collectStrings(v) : [],
      );

    const allText = [
      MODEL_BLIND_WARNING,
      DEFAULT_DISCLAIMER,
      NETWORK_UNAVAILABLE_MESSAGE,
      ...collectStrings(NEWS_RISK_LEVEL_META),
      ...collectStrings(NEWS_TONE_META),
      ...collectStrings(NEWS_IMPACT_META),
      ...collectStrings(NEWS_SOURCE_META),
      ...collectStrings(NEWS_STATUS_META),
      formatUpcomingEvent({ type: 'earnings', date: '2026-12-19', daysUntil: 6 }),
    ]
      .join(' ')
      .toLowerCase();

    expect(allText).not.toMatch(/vegyél|adj el|esni fog|emelkedni fog|árcél/);
  });
});
