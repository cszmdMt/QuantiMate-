import { narrateDrivers, narrateSelection } from '../../../domain/policies/ExplanationNarrative.js';
import { PUBLISHED_STUDY } from '../../../domain/models/PublishedStudy.js';
import { useWhy } from '../hooks/useWhy.js';
import ForceField3D from './ForceField3D.jsx';
import './WhyPanel.css';

const VERSION = PUBLISHED_STUDY.version;

/**
 * „Miért?” — mi mozgatja a becslést. Élő magyarázat esetén a legerősebb
 * tényezők; addig a közzétett modellválasztásokból levont valós tanulságok.
 */
export default function WhyPanel({ ticker = PUBLISHED_STUDY.ticker }) {
  const { live, published, applies } = useWhy(ticker);
  const drivers = live.data ? narrateDrivers(live.data) : null;
  const lessons =
    applies && published.status === 'success' && published.data
      ? published.data.bands.map((band) => narrateSelection(band, VERSION)).filter(Boolean)
      : [];

  return (
    <section className="qm-why" aria-label="Miért?">
      <header className="qm-why__header">
        <h2>Miért?</h2>
        <p>{drivers ? `Mi mozgatja most a becslést (${live.data.asOf})` : `Mit tanult a modell a közzétett ${PUBLISHED_STUDY.ticker}-tesztekből`}</p>
      </header>
      {drivers ? (
        <ol className="qm-why__drivers">
          {drivers.map((driver) => (
            <li key={driver.group}>
              <span className="qm-why__share" style={{ '--share': `${driver.share}%` }}>
                {driver.share} %
              </span>
              <span>{driver.text}</span>
            </li>
          ))}
        </ol>
      ) : lessons.length > 0 ? (
        <>
          <ul className="qm-why__lessons">
            {lessons.map((lesson) => (
              <li key={lesson.text} data-reference={['naive', 'ewma', 'har'].includes(lesson.group)}>
                {lesson.text}
              </li>
            ))}
          </ul>
          <p className="qm-why__note">
            Forrás: a közzétett {VERSION} futások ({PUBLISHED_STUDY.ticker}) modellválasztásai (30 dátumpár × 50 seed sávonként). Az aktuális napi
            magyarázat a magyarázó végpont elkészülte után jelenik meg itt.
          </p>
        </>
      ) : !applies ? (
        <p className="qm-why__note">
          {ticker}-ra nem készült közzétett teszt, ezért itt nem mutatunk tanulságokat — az NVDA-ra kapott eredmények
          más részvényre nem vihetők át. Tickerre szabott magyarázat a magyarázó végpont elkészülte után jelenik meg.
        </p>
      ) : published.status === 'error' ? (
        <p className="qm-why__note">A közzétett modellválasztások most nem érhetők el.</p>
      ) : (
        <p className="qm-why__note">Betöltés…</p>
      )}
      <ForceField3D explanation={live.data ?? null} />
    </section>
  );
}
