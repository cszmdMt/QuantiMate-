import { formatPrice, formatReturn } from '../../../domain/policies/Formatters.js';

/** Egy horizont összefoglalója: medián, várható hozam, 50/90 %-os sáv. */
export default function HorizonForecastCard({ forecast, horizon }) {
  const [lower90, upper90] = horizon.band90;
  const [lower50, upper50] = horizon.band50;
  return (
    <article className="qm-horizon">
      <header className="qm-horizon__header">
        <h3>+{horizon.horizon}D</h3>
        <span>{horizon.targetDate}</span>
      </header>
      <p className="qm-horizon__median">{formatPrice(horizon.median)}</p>
      <p className="qm-horizon__return">{formatReturn(forecast.expectedReturn(horizon))} median</p>
      <dl className="qm-horizon__bands">
        <div>
          <dt>50 % band</dt>
          <dd>
            {formatPrice(lower50)} – {formatPrice(upper50)}
          </dd>
        </div>
        <div>
          <dt>90 % band</dt>
          <dd>
            {formatPrice(lower90)} – {formatPrice(upper90)}
          </dd>
        </div>
        <div>
          <dt>width 90 %</dt>
          <dd>{formatReturn(forecast.relativeWidth90(horizon)).replace('+', '')}</dd>
        </div>
      </dl>
      <span className="qm-horizon__calibration" data-calibrated={horizon.isCalibrated}>
        {horizon.isCalibrated ? 'CONFORMAL' : 'RAW QUANTILES'}
      </span>
    </article>
  );
}
