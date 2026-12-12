import { formatPrice, formatReturn } from '../../../domain/policies/Formatters.js';
import DecodeText from '../../../shared/components/DecodeText.jsx';
import Term from '../../../shared/components/Term.jsx';
import { horizonTransitionName, transitionStyle } from '../../../shared/transitions/viewTransitionNames.js';

/**
 * Egy horizont összefoglalója. A fő szám a 90 %-os tartomány: a modell az
 * árnál irányt nem jósol (a medián a mai záróár), a hasznos információ a sáv.
 */
export default function HorizonForecastCard({ forecast, horizon }) {
  const [lower90, upper90] = horizon.band90;
  const [lower50, upper50] = horizon.band50;
  const origin = forecast.originPrice;
  return (
    <article className="qm-horizon" style={transitionStyle(horizonTransitionName(horizon.horizon))}>
      <header className="qm-horizon__header">
        <h3>+{horizon.horizon}D</h3>
        <span>{horizon.targetDate}</span>
      </header>
      <p className="qm-horizon__range-label">
        90 % eséllyel ebben a <Term id="band">sávban</Term>
      </p>
      <p className="qm-horizon__range">
        <DecodeText value={`${formatPrice(lower90, '')} – ${formatPrice(upper90, '')}`} /> <small>USD</small>
      </p>
      <p className="qm-horizon__return">
        {formatReturn(lower90 / origin - 1, 1)} … {formatReturn(upper90 / origin - 1, 1)} a mai zárótól
      </p>
      <dl className="qm-horizon__bands">
        <div>
          <dt>valószínű (50 %)</dt>
          <dd>
            {formatPrice(lower50, '')} – {formatPrice(upper50, '')}
          </dd>
        </div>
        <div>
          <dt>medián</dt>
          <dd>{formatPrice(horizon.median, '')} (mai záró — irányt nem jósol)</dd>
        </div>
      </dl>
      <span className="qm-horizon__calibration" data-calibrated={horizon.isCalibrated}>
        {horizon.isCalibrated ? 'KALIBRÁLT (ACI)' : 'MÚLTBELI KVANTILIS'}
      </span>
    </article>
  );
}
