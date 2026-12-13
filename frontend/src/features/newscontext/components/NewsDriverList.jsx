import { impactMeta, sourceMeta } from '../../../domain/policies/NewsRiskPolicy.js';
import Term from '../../../shared/components/Term.jsx';
import './NewsDriverList.css';

function formatPublishedAt(iso) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleString('hu-HU', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * A hírkörnyezet-értékelés alapjául szolgáló hírek és SEC-bejelentések (8-K, 10-Q, 10-K) listája.
 * Haladó nézetben (vagy `no_api_key` állapotban) látszik.
 */
export default function NewsDriverList({ drivers = [] }) {
  if (!Array.isArray(drivers) || drivers.length === 0) {
    return <p className="qm-news-drivers__empty">Nincs kiemelt hír vagy bejelentés ehhez az értékeléshez.</p>;
  }

  return (
    <ul className="qm-news-drivers" aria-label="Kiemelt hírek és bejelentések">
      {drivers.map((driver, index) => {
        const impact = impactMeta(driver.impact);
        const source = sourceMeta(driver.source);
        const when = formatPublishedAt(driver.publishedAt);
        const key = `${driver.url ?? driver.title}-${driver.publishedAt ?? index}`;

        return (
          <li key={key} className="qm-news-drivers__item">
            <span
              className="qm-news-drivers__impact"
              data-severity={impact.severity}
              aria-label={impact.label}
              title={impact.label}
            >
              <span aria-hidden="true">{impact.icon}</span>
              <span>{impact.shortLabel}</span>
            </span>

            <div className="qm-news-drivers__content">
              <div className="qm-news-drivers__title">
                {driver.url ? (
                  <a
                    href={driver.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="qm-news-drivers__link"
                  >
                    {driver.title}
                    <span className="qm-news-drivers__ext" aria-hidden="true"> ↗</span>
                  </a>
                ) : (
                  <span>{driver.title}</span>
                )}
              </div>
              <div className="qm-news-drivers__meta">
                <span className="qm-news-drivers__source">
                  {driver.source === 'sec' ? <Term id="secFiling">{source.label}</Term> : source.label}
                </span>
                {when && <time dateTime={driver.publishedAt}>{when}</time>}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
