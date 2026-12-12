import { narrateBriefing } from '../../../domain/policies/BriefingNarrative.js';
import BriefingCinema from './BriefingCinema.jsx';

/** A nap főmondata és a hozzá tartozó, köznyelvi részletek. */
export default function BriefingHeadline({ briefing }) {
  const { headline, sentences } = narrateBriefing(briefing);
  const regime = briefing.regimeInfo;
  return (
    <section className="qm-brief-hero">
      <div className="qm-brief-hero__meta">
        <span>{briefing.asOf}</span>
        <span>utolsó záró: {briefing.lastClose?.toFixed(2)} $</span>
        {briefing.mode && <span>{briefing.mode === 'live' ? 'élő előrejelzés' : 'pótolt előrejelzés'}</span>}
        {regime && (
          <span className="qm-brief-hero__regime" data-tone={regime.tone}>
            {regime.label}
          </span>
        )}
        <BriefingCinema briefing={briefing} />
      </div>
      <h2 className="qm-brief-hero__headline">{headline}</h2>
      <ul className="qm-brief-hero__sentences">
        {sentences.map((sentence) => (
          <li key={sentence.text} data-tone={sentence.tone}>
            {sentence.text}
          </li>
        ))}
      </ul>
    </section>
  );
}
