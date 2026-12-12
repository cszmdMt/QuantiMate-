import { formatPrice, formatReturn } from '../../../domain/policies/Formatters.js';
import DecodeText from '../../../shared/components/DecodeText.jsx';
import Term from '../../../shared/components/Term.jsx';
import { horizonTransitionName, transitionStyle } from '../../../shared/transitions/viewTransitionNames.js';

/** Horizontonként a várható tartomány egy vízszintes sávon, az utolsó záróhoz mérve. */
export default function RangeCards({ briefing }) {
  const last = briefing.lastClose;
  const all = briefing.horizons.flatMap((h) => [h.lower90, h.upper90]);
  const min = Math.min(...all, last);
  const max = Math.max(...all, last);
  const pos = (value) => `${((value - min) / (max - min || 1)) * 100}%`;

  return (
    <section className="qm-ranges">
      {briefing.horizons.map((h) => (
        <article key={h.horizon} className="qm-range" style={transitionStyle(horizonTransitionName(h.horizon))}>
          <header>
            <h3>{h.horizon === 1 ? 'Holnap' : `${h.horizon} nap`}</h3>
            <span>
              90 % <Term id="band">sáv</Term>: {formatReturn(h.lower90 / last - 1, 1)} … {formatReturn(h.upper90 / last - 1, 1)}
            </span>
          </header>
          <div className="qm-range__track" aria-hidden="true">
            <i className="qm-range__band90" style={{ left: pos(h.lower90), width: `calc(${pos(h.upper90)} - ${pos(h.lower90)})` }} />
            <i className="qm-range__band50" style={{ left: pos(h.lower50), width: `calc(${pos(h.upper50)} - ${pos(h.lower50)})` }} />
            <i className="qm-range__last" style={{ left: pos(last) }} />
          </div>
          <footer>
            <DecodeText value={formatPrice(h.lower90)} />
            <DecodeText value={formatPrice(h.upper90)} />
          </footer>
        </article>
      ))}
    </section>
  );
}
