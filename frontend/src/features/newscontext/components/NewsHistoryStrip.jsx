import { useState } from 'react';
import { riskLevelMeta, statusMeta, toneMeta } from '../../../domain/policies/NewsRiskPolicy.js';
import './NewsHistoryStrip.css';

const LEGEND_LEVELS = ['low', 'normal', 'elevated', 'high'];

/**
 * Napokra bontott színsáv az elmúlt ~60 nap hírkörnyezet-értékeléseiből (időrendben,
 * balról jobbra a legrégebbi → legfrissebb). Csak haladó nézetben jelenik meg.
 */
export default function NewsHistoryStrip({ entries = [], status = 'success' }) {
  // A kijelölés a napra (as_of) mutat, nem a pozícióra: friss adatnál nem ugrik át egy másik napra.
  const [selectedAsOf, setSelectedAsOf] = useState(null);

  if (status === 'loading' && entries.length === 0) {
    return <p className="qm-news-history__note">Előzmény-sáv betöltése…</p>;
  }

  if (status === 'error') {
    return <p className="qm-news-history__note">Az elmúlt napok hírkörnyezet-előzményei most nem érhetők el.</p>;
  }

  if (!Array.isArray(entries) || entries.length === 0) {
    return <p className="qm-news-history__note">Még nincs korábbi napi hírértékelés az előzmény-sávhoz.</p>;
  }

  const first = entries[0]?.asOf ?? '';
  const last = entries[entries.length - 1]?.asOf ?? '';
  const active = selectedAsOf !== null ? entries.find((e) => e.asOf === selectedAsOf) ?? null : null;

  return (
    <div className="qm-news-history" role="region" aria-label={`Hírkörnyezet előzmény-sáv (${entries.length} nap)`}>
      <div className="qm-news-history__header">
        <span className="qm-news-history__title">Elmúlt {entries.length} nap kockázati sávja</span>
        <span className="qm-news-history__legend" aria-label="Jelmagyarázat: magasabb oszlop = nagyobb kockázat">
          {LEGEND_LEVELS.map((level) => {
            const meta = riskLevelMeta(level);
            return (
              <span key={level} className="qm-news-history__legend-item">
                <i data-risk={level} aria-hidden="true" />
                <span aria-hidden="true">{meta.icon}</span> {meta.label}
              </span>
            );
          })}
        </span>
      </div>

      <div className="qm-news-history__strip" role="group" aria-label="Napi értékelések — válassz egy napot a részletekhez">
        {entries.map((entry, idx) => {
          const isOk = entry.status === 'ok' || entry.status === 'stale';
          const risk = isOk ? riskLevelMeta(entry.riskLevel) : null;
          const st = statusMeta(entry.status, entry.asOf);
          const tone = entry.tone ? toneMeta(entry.tone) : null;
          const isSelected = selectedAsOf !== null && entry.asOf === selectedAsOf;
          const cellRisk = isOk ? (entry.riskLevel ?? 'unknown') : 'none';
          const label = isOk
            ? `${entry.asOf ?? '?'}: ${risk.fullLabel}${tone ? `, ${tone.label.toLowerCase()} hangnem` : ''}`
            : `${entry.asOf ?? '?'}: ${st.label}`;

          return (
            <button
              key={`${entry.asOf ?? idx}-${idx}`}
              type="button"
              className="qm-news-history__cell"
              data-risk={cellRisk}
              data-selected={isSelected}
              aria-pressed={isSelected}
              title={label}
              aria-label={label}
              onClick={() => setSelectedAsOf(isSelected ? null : entry.asOf)}
              onFocus={() => setSelectedAsOf(entry.asOf)}
            />
          );
        })}
      </div>

      <div className="qm-news-history__dates">
        <span>{first}</span>
        <span>{last}</span>
      </div>

      {active && (
        <p className="qm-news-history__detail" aria-live="polite">
          <strong>{active.asOf ?? '—'}</strong> ·{' '}
          {active.status === 'ok' || active.status === 'stale'
            ? `${riskLevelMeta(active.riskLevel).icon} ${riskLevelMeta(active.riskLevel).fullLabel}${
                active.tone ? ` · Hangnem: ${toneMeta(active.tone).label}` : ''
              }`
            : statusMeta(active.status, active.asOf).message}
        </p>
      )}
    </div>
  );
}
