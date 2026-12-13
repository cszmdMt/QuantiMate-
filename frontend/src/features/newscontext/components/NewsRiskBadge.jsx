import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../../app/routes.js';
import {
  disclaimerBody,
  MODEL_BLIND_WARNING,
  NETWORK_UNAVAILABLE_MESSAGE,
  riskLevelMeta,
  statusMeta,
  toneMeta,
} from '../../../domain/policies/NewsRiskPolicy.js';
import { useNewsContext } from '../hooks/useNewsContext.js';
import './NewsRiskBadge.css';

/**
 * Kockázati jelvény: szín + ikon + magyar felirat, billentyűzettel elérhető és
 * akadálymentes (`aria-label`). Használható statikusan (Briefing fejléc) vagy
 * linkként / lenyitható gombként (Forecast oldal).
 */
export default function NewsRiskBadge({
  context = null,
  requestStatus = 'success',
  prefix = 'Hírkörnyezet',
  to = null,
  onClick = null,
  expanded = undefined,
  controlsId = undefined,
}) {
  if (requestStatus === 'loading' && !context) {
    return (
      <span
        className="qm-news-badge"
        data-severity="none"
        aria-label={`${prefix}: betöltés`}
      >
        <span className="qm-news-badge__icon" aria-hidden="true">…</span>
        <span className="qm-news-badge__text">{prefix}: betöltés</span>
      </span>
    );
  }

  let severity = 'none';
  let icon = '?';
  let label = 'nem elérhető';
  let ariaText = `${prefix}: ${NETWORK_UNAVAILABLE_MESSAGE}`;

  if (requestStatus === 'error' || !context) {
    const meta = statusMeta('unknown');
    severity = meta.severity;
    icon = meta.icon;
    label = meta.label.toLowerCase();
    ariaText = `${prefix}: ${meta.message}`;
  } else if (context.isAvailable) {
    const risk = riskLevelMeta(context.riskLevel);
    severity = risk.severity;
    icon = risk.icon;
    label = `${risk.label.toLowerCase()} kockázat${context.isStale ? ' (régebbi)' : ''}`;
    ariaText = `${prefix}: ${risk.fullLabel}${context.isStale ? ' — régebbi értékelés' : ''}`;
  } else {
    const meta = statusMeta(context.status, context.asOf);
    severity = meta.severity;
    icon = meta.icon;
    label = meta.label.toLowerCase();
    ariaText = `${prefix}: ${meta.message}`;
  }

  const content = (
    <>
      <span className="qm-news-badge__icon" aria-hidden="true">{icon}</span>
      <span className="qm-news-badge__text">
        {prefix ? `${prefix}: ` : ''}
        {label}
      </span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className="qm-news-badge qm-news-badge--interactive"
        data-severity={severity}
        aria-label={ariaText}
        aria-expanded={expanded}
        aria-controls={controlsId}
        onClick={onClick}
      >
        {content}
        <span className="qm-news-badge__caret" aria-hidden="true">{expanded ? '▴' : '▾'}</span>
      </button>
    );
  }

  if (to) {
    return (
      <Link
        to={to}
        className="qm-news-badge qm-news-badge--interactive"
        data-severity={severity}
        aria-label={`${ariaText} — részletek megnyitása`}
      >
        {content}
        <span className="qm-news-badge__caret" aria-hidden="true">→</span>
      </Link>
    );
  }

  return (
    <span className="qm-news-badge" data-severity={severity} aria-label={ariaText}>
      {content}
    </span>
  );
}

/**
 * A Forecast-jelvény lenyíló részének tartalma (tiszta megjelenítő, külön tesztelhető):
 * kockázati hatás, hangnem, elavultság és a „modell nem látta” figyelmeztetés egyszer.
 */
export function ForecastNewsDetails({ context = null, requestStatus = 'success' }) {
  const st = context ? statusMeta(context.status, context.asOf) : statusMeta('unknown');
  const tone = context?.tone ? toneMeta(context.tone) : null;

  if (requestStatus === 'error' || !context) {
    return <p className="qm-news-badge__note">{NETWORK_UNAVAILABLE_MESSAGE}</p>;
  }
  if (!context.isAvailable) {
    return <p className="qm-news-badge__note">{st.message}</p>;
  }
  return (
    <>
      {context.isStale && <p className="qm-news-badge__stale">{st.message}</p>}
      {tone && (
        <p className="qm-news-badge__meta">
          Hangnem: <strong>{tone.icon} {tone.label}</strong>
          {context.asOf ? ` · ${context.asOf}` : ''}
        </p>
      )}
      {context.implicationHu && <p className="qm-news-badge__implication">{context.implicationHu}</p>}
      <p className="qm-news-badge__warning">
        <strong>{MODEL_BLIND_WARNING}</strong> {disclaimerBody(context.disclaimerHu)}
      </p>
    </>
  );
}

/**
 * Kompakt, lenyitható hírkörnyezet-jelvény a Forecast oldal sávja mellé:
 * kattintásra helyben mutatja a kockázati összefoglalót és a figyelmeztetést,
 * valamint közvetlen hivatkozást ad a Briefing teljes paneljére.
 */
export function ForecastNewsBadge({ ticker }) {
  const news = useNewsContext(ticker, { includeHistory: false });
  const [open, setOpen] = useState(false);
  const detailsId = `qm-forecast-news-details-${String(ticker ?? '').toLowerCase()}`;

  return (
    <div className="qm-news-badge-wrap">
      <NewsRiskBadge
        context={news.data}
        requestStatus={news.status}
        onClick={() => setOpen((v) => !v)}
        expanded={open}
        controlsId={detailsId}
      />
      {open && (
        <div id={detailsId} className="qm-news-badge__popover" role="region" aria-label="Hírkörnyezet részletei">
          <ForecastNewsDetails context={news.data} requestStatus={news.status} />
          <Link to={`${ROUTES.briefing}#news-context`} className="qm-news-badge__link">
            Teljes hírkörnyezet-panel a Briefing oldalon →
          </Link>
        </div>
      )}
    </div>
  );
}
