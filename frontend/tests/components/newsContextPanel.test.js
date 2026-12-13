import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { NewsContext, NewsHistoryEntry } from '../../src/domain/models/NewsContext.js';
import { NewsContextPanelView } from '../../src/features/newscontext/components/NewsContextPanel.jsx';
import NewsRiskBadge, { ForecastNewsDetails } from '../../src/features/newscontext/components/NewsRiskBadge.jsx';

const sampleOk = new NewsContext({
  ticker: 'NVDA',
  status: 'ok',
  asOf: '2026-12-11',
  generatedAt: '2026-12-11T22:00:03+00:00',
  riskLevel: 'elevated',
  tone: 'negative',
  summaryHu: 'Az elmúlt két napban három negatív hír jelent meg (exportkorlátozás, elemzői leminősítés).',
  implicationHu: 'A következő napokban a kilengés a szokásosnál nagyobb lehet.',
  drivers: [
    {
      title: 'US weighs new export limits on AI chips',
      source: 'yahoo',
      publishedAt: '2026-12-11T14:20:00+00:00',
      url: 'https://finance.yahoo.com/news/1',
      impact: 'negative',
    },
    {
      title: 'Form 8-K filing',
      source: 'sec',
      publishedAt: '2026-12-11T09:00:00+00:00',
      url: null,
      impact: 'neutral',
    },
  ],
  upcomingEvents: [{ type: 'earnings', date: '2026-12-19', daysUntil: 6 }],
  model: 'gemini-2.5-flash',
  chainOk: true,
  disclaimerHu: 'A modell ezeket a híreket nem látta. Ez tájékoztatás, nem befektetési tanács.',
});

const sampleHistory = [
  new NewsHistoryEntry({ asOf: '2026-12-10', status: 'ok', riskLevel: 'normal', tone: 'neutral' }),
  new NewsHistoryEntry({ asOf: '2026-12-11', status: 'ok', riskLevel: 'elevated', tone: 'negative' }),
];

const renderPanel = (props) =>
  renderToStaticMarkup(createElement(MemoryRouter, null, createElement(NewsContextPanelView, props)));

describe('NewsContextPanelView', () => {
  it('ok állapot kezdő módban: jelvény, implication_hu, esemény és figyelmeztetés látszik, hírlista és előzmény nem', () => {
    const html = renderPanel({
      ticker: 'NVDA',
      requestStatus: 'success',
      context: sampleOk,
      history: { status: 'success', data: sampleHistory },
      isExpert: false,
    });

    expect(html).toContain('emelkedett kockázat');
    expect(html).toContain('A következő napokban a kilengés a szokásosnál nagyobb lehet.');
    expect(html).toContain('Gyorsjelentés 6 nap múlva (2026-12-19)');
    expect(html).toContain('A modell ezeket a híreket nem látta.');
    expect(html).toContain('Ez tájékoztatás, nem befektetési tanács.');
    // Kezdő módban a részletes hírlista, összefoglaló és előzmény-sáv rejtve van
    expect(html).not.toContain('US weighs new export limits on AI chips');
    expect(html).not.toContain('Elmúlt 2 nap kockázati sávja');
    expect(html).not.toContain('Az elmúlt két napban három negatív hír jelent meg');
  });

  it('ok állapot haladó módban: összefoglaló, teljes hírlista (rel=noopener noreferrer) és előzmény-sáv is látszik', () => {
    const html = renderPanel({
      ticker: 'NVDA',
      requestStatus: 'success',
      context: sampleOk,
      history: { status: 'success', data: sampleHistory },
      isExpert: true,
    });

    expect(html).toContain('Hangnem: Negatív');
    expect(html).toContain('Az elmúlt két napban három negatív hír jelent meg');
    expect(html).toContain('US weighs new export limits on AI chips');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('SEC-bejelentés');
    // A SEC-forrás fogalomtár-buboréka mindhárom bejelentéstípust megnevezi
    expect(html).toContain('a 10-Q a negyedéves, a 10-K az éves jelentés');
    expect(html).toContain('Elmúlt 2 nap kockázati sávja');
    // Az előzmény-sáv cellái valódi gombok maradnak (nincs felülírt szerep), kijelölési állapottal
    expect(html).not.toContain('role="listitem"');
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-pressed="false"');
    // A jelmagyarázat nem rejtett, és ikonnal + szöveggel is jelöli a szinteket
    expect(html).toContain('Jelmagyarázat: magasabb oszlop = nagyobb kockázat');
    expect(html).toContain('⚠</span> Magas');
    expect(html).toContain('gemini-2.5-flash');
    expect(html.split('A modell ezeket a híreket nem látta.')).toHaveLength(2);
  });

  it('unavailable állapotban üres/tájékoztató üzenetet mutat', () => {
    const html = renderPanel({
      ticker: 'AMD',
      requestStatus: 'success',
      context: new NewsContext({ ticker: 'AMD', status: 'unavailable' }),
      isExpert: false,
    });

    expect(html).toContain('Még nincs hírértékelés erre a napra.');
  });

  it('no_api_key állapotban kulcs-üzenetet és az elérhető híreket is mutatja', () => {
    const html = renderPanel({
      ticker: 'NVDA',
      requestStatus: 'success',
      context: new NewsContext({
        ticker: 'NVDA',
        status: 'no_api_key',
        drivers: sampleOk.drivers,
        disclaimerHu: 'A modell ezeket a híreket nem látta.',
      }),
      isExpert: false,
    });

    expect(html).toContain('Gemini API-kulcs');
    expect(html).toContain('US weighs new export limits on AI chips');
  });

  it('error állapotban hibaüzenetet mutat összeomlás nélkül', () => {
    const html = renderPanel({
      ticker: 'MSFT',
      requestStatus: 'success',
      context: new NewsContext({ ticker: 'MSFT', status: 'error' }),
      isExpert: true,
    });

    expect(html).toContain('A legutóbbi hírelemzés nem sikerült.');
  });

  it('stale állapotban dátumos elavulási jelzést és a meglévő tartalmat is mutatja', () => {
    const html = renderPanel({
      ticker: 'NVDA',
      requestStatus: 'success',
      context: new NewsContext({
        ticker: 'NVDA',
        status: 'stale',
        asOf: '2026-12-01',
        riskLevel: 'high',
        tone: 'mixed',
        implicationHu: 'A kilengés továbbra is magas lehet.',
        disclaimerHu: 'A modell ezeket a híreket nem látta.',
      }),
      isExpert: false,
    });

    expect(html).toContain('Az utolsó hírelemzés régebbi (2026-12-01) — lehet, hogy elavult.');
    expect(html).toContain('magas kockázat (régebbi)');
    expect(html).toContain('A kilengés továbbra is magas lehet.');
  });

  it('elavult, kockázati szint nélküli értékelésnél csak egyszer írja ki az elavulást, ismeretlen kockázatot nem', () => {
    const context = new NewsContext({ ticker: 'NVDA', status: 'stale', asOf: '2026-12-01' });
    const html = renderPanel({ ticker: 'NVDA', requestStatus: 'success', context, isExpert: true });

    const visibleText = html.replace(/<[^>]*>/g, ' ');
    expect(visibleText.split('Az utolsó hírelemzés régebbi (2026-12-01)')).toHaveLength(2);
    expect(html).not.toContain('Ismeretlen kockázat');
    expect(html).not.toContain('ismeretlen kockázat');
    expect(html).toContain('régebbi');
  });

  it('404 / hálózati hiba esetén sem omlik össze, hanem nem elérhető állapotot mutat', () => {
    const html = renderPanel({
      ticker: 'UNKNOWN',
      requestStatus: 'error',
      context: null,
      isExpert: false,
      onRetry: () => {},
    });

    expect(html).toContain('A hírkörnyezet-értékelés most nem érhető el.');
    expect(html).toContain('Újrapróbálás');
  });

  it('betöltési állapotban tájékoztató szöveget mutat', () => {
    const html = renderPanel({
      ticker: 'NVDA',
      requestStatus: 'loading',
      context: null,
      isExpert: false,
    });

    expect(html).toContain('Hírkörnyezet betöltése…');
  });

  it('sérült hash-lánc esetén riasztást jelenít meg', () => {
    const html = renderPanel({
      ticker: 'NVDA',
      requestStatus: 'success',
      context: new NewsContext({ ticker: 'NVDA', status: 'ok', riskLevel: 'normal', chainOk: false }),
      isExpert: false,
    });

    expect(html).toContain('hash-lánca sérült');
  });

  it('ismeretlen lánc-állapotnál (hiányzó chain_ok) jelzi, hogy a hitelesség nem igazolt', () => {
    const unknownChain = renderPanel({
      ticker: 'NVDA',
      requestStatus: 'success',
      context: new NewsContext({ ticker: 'NVDA', status: 'ok', riskLevel: 'normal' }),
      isExpert: false,
    });
    expect(unknownChain).toContain('lánc-ellenőrzése nem érhető el');
    expect(unknownChain).not.toContain('hash-lánca sérült');

    // Ép lánc mellett nincs figyelmeztetés
    expect(renderPanel({ requestStatus: 'success', context: sampleOk })).not.toContain('lánc-ellenőrzése');
  });
});

describe('ForecastNewsDetails', () => {
  const renderDetails = (props) => renderToStaticMarkup(createElement(ForecastNewsDetails, props));
  const count = (html, text) => html.split(text).length - 1;

  it('a „modell nem látta” figyelmeztetés pontosan egyszer szerepel, a nyilatkozattal együtt', () => {
    const html = renderDetails({ context: sampleOk, requestStatus: 'success' });
    expect(count(html, 'A modell ezeket a híreket nem látta.')).toBe(1);
    expect(html).toContain('Ez tájékoztatás, nem befektetési tanács.');
    expect(html).toContain('A következő napokban a kilengés a szokásosnál nagyobb lehet.');
  });

  it('értékelés nélkül az állapotüzenetet, hálózati hibánál a nem elérhető üzenetet mutatja', () => {
    const unavailable = renderDetails({ context: new NewsContext({ ticker: 'AMD', status: 'unavailable' }) });
    expect(unavailable).toContain('Még nincs hírértékelés erre a napra.');
    expect(unavailable).not.toContain('nem látta');

    const failed = renderDetails({ context: null, requestStatus: 'error' });
    expect(failed).toContain('A hírkörnyezet-értékelés most nem érhető el.');
  });
});

describe('NewsRiskBadge', () => {
  it('ikonnal, szöveggel és aria-label-lel renderel linkként és gombként is', () => {
    const asLink = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(NewsRiskBadge, { context: sampleOk, to: '/briefing#news-context' }),
      ),
    );
    expect(asLink).toContain('aria-label="Hírkörnyezet: Emelkedett kockázat — részletek megnyitása"');
    expect(asLink).toContain('▲');
    expect(asLink).toContain('emelkedett kockázat');

    const asButton = renderToStaticMarkup(
      createElement(NewsRiskBadge, {
        context: sampleOk,
        onClick: () => {},
        expanded: false,
        controlsId: 'details-1',
      }),
    );
    expect(asButton).toContain('aria-expanded="false"');
    expect(asButton).toContain('aria-controls="details-1"');
  });
});
