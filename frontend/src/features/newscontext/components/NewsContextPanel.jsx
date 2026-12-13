import { useUserMode } from '../../../app/providers/UserModeProvider.jsx';
import {
  disclaimerBody,
  formatUpcomingEvent,
  MODEL_BLIND_WARNING,
  NETWORK_UNAVAILABLE_MESSAGE,
  statusMeta,
  toneMeta,
} from '../../../domain/policies/NewsRiskPolicy.js';
import Term from '../../../shared/components/Term.jsx';
import { useNewsContext } from '../hooks/useNewsContext.js';
import NewsDriverList from './NewsDriverList.jsx';
import NewsHistoryStrip from './NewsHistoryStrip.jsx';
import NewsRiskBadge from './NewsRiskBadge.jsx';
import './NewsContextPanel.css';

/**
 * Tiszta megjelenítő nézet a Hírkörnyezet-panelhez (közvetlenül tesztelhető minden
 * állapotban és kezdő/haladó módban).
 */
export function NewsContextPanelView({
  ticker = 'NVDA',
  requestStatus = 'success',
  context = null,
  history = { status: 'idle', data: [] },
  isExpert = false,
  onRetry = null,
}) {
  const isLoading = requestStatus === 'loading' && !context;
  const isNetworkError = requestStatus === 'error' || (!isLoading && !context);
  const st = context ? statusMeta(context.status, context.asOf) : statusMeta('unknown');
  const tone = context?.isAvailable && context.tone ? toneMeta(context.tone) : null;
  const upcoming = context?.upcomingEvents ?? [];
  const disclaimerText = disclaimerBody(context?.disclaimerHu);

  return (
    <section
      id="news-context"
      className="qm-news-panel"
      aria-label={`Hírkörnyezet — ${ticker}`}
    >
      <header className="qm-news-panel__header">
        <div className="qm-news-panel__heading">
          <h2>
            <Term id="newsContext">Hírkörnyezet</Term>
          </h2>
          <p>
            {ticker} · friss hírek és bejelentések várható{' '}
            <Term id="volatilitySwing">kilengésre</Term> gyakorolt hatása
            {context?.asOf ? ` (${context.asOf})` : ''}
          </p>
        </div>

        <div className="qm-news-panel__badges">
          <NewsRiskBadge context={context} requestStatus={requestStatus} prefix="Kockázat" />
          {isExpert && tone && (
            <span
              className="qm-news-panel__tone"
              data-severity={tone.severity}
              aria-label={`Hírek hangneme: ${tone.label}`}
            >
              <span aria-hidden="true">{tone.icon}</span> Hangnem: {tone.label}
            </span>
          )}
        </div>
      </header>

      {isLoading ? (
        <p className="qm-news-panel__status" role="status">
          Hírkörnyezet betöltése…
        </p>
      ) : isNetworkError ? (
        <div className="qm-news-panel__empty" role="status">
          <p>{NETWORK_UNAVAILABLE_MESSAGE}</p>
          {onRetry && (
            <button type="button" className="qm-dash-button" onClick={onRetry}>
              Újrapróbálás
            </button>
          )}
        </div>
      ) : (
        <div className="qm-news-panel__body">
          {context.chainOk === false && (
            <p className="qm-news-panel__alert" role="alert">
              A hírnapló hash-lánca sérült — az adatok hitelessége nem garantált.
            </p>
          )}

          {context.chainOk === null && context.isAvailable && (
            <p className="qm-news-panel__stale" role="status">
              A hírnapló lánc-ellenőrzése nem érhető el — az értékelés hitelessége most nem igazolt.
            </p>
          )}

          {!context.isAvailable && (
            <p className="qm-news-panel__status" data-severity={st.severity} role="status">
              <span aria-hidden="true">{st.icon} </span>
              {st.message}
            </p>
          )}

          {context.isAvailable && context.isStale && (
            <p className="qm-news-panel__stale" role="status">
              <span aria-hidden="true">{st.icon} </span>
              {st.message}
            </p>
          )}

          {context.isAvailable && (
            <>
              {isExpert && context.summaryHu && (
                <div className="qm-news-panel__block">
                  <h3 className="qm-news-panel__label">Összefoglaló</h3>
                  <p className="qm-news-panel__text">{context.summaryHu}</p>
                </div>
              )}

              {context.implicationHu && (
                <div className="qm-news-panel__block qm-news-panel__block--implication">
                  <h3 className="qm-news-panel__label">Mit jelent ez a becsült sávra nézve?</h3>
                  <p className="qm-news-panel__text">{context.implicationHu}</p>
                </div>
              )}
            </>
          )}

          {upcoming.length > 0 && (
            <ul className="qm-news-panel__events" aria-label="Közelgő események">
              {upcoming.map((ev, idx) => {
                const label = formatUpcomingEvent(ev);
                if (!label) return null;
                return (
                  <li key={`${ev.type}-${ev.date ?? idx}`} className="qm-news-panel__event">
                    <span aria-hidden="true">📅</span> {label}
                  </li>
                );
              })}
            </ul>
          )}

          {((isExpert && context.isAvailable) || (context.status === 'no_api_key' && context.drivers.length > 0)) && (
            <div className="qm-news-panel__drivers">
              <h3 className="qm-news-panel__label">Kiemelt hírek és bejelentések</h3>
              <NewsDriverList drivers={context.drivers} />
            </div>
          )}

          {/* A ticker a kulcs: tickerváltáskor a sáv új példány, így a korábbi kijelölés törlődik. */}
          {isExpert && <NewsHistoryStrip key={ticker} entries={history.data} status={history.status} />}

          {(context.isAvailable || context.status === 'no_api_key') && (
            <div className="qm-news-panel__warning" role="note">
              <strong>{MODEL_BLIND_WARNING}</strong> {disclaimerText}
              {isExpert && context.model && (
                <span className="qm-news-panel__model"> · Elemző modell: {context.model}</span>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * Hírkörnyezet-panel a Briefing oldalra: a kiválasztott ticker napi értékelését
 * és (haladó nézetben) 60 napos előzményeit jeleníti meg.
 */
export default function NewsContextPanel({ ticker }) {
  const { isExpert } = useUserMode();
  const news = useNewsContext(ticker, { includeHistory: isExpert, limit: 60 });

  return (
    <NewsContextPanelView
      ticker={ticker}
      requestStatus={news.status}
      context={news.data}
      history={news.history}
      isExpert={isExpert}
      onRetry={news.retry}
    />
  );
}
