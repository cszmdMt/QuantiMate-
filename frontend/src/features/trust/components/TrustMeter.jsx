import { formatRate } from '../../../domain/policies/Formatters.js';
import ExpertOnly from '../../../shared/components/ExpertOnly.jsx';
import Term from '../../../shared/components/Term.jsx';
import { useTrust } from '../hooks/useTrust.js';
import './TrustMeter.css';

const R = 70;
const ARC = Math.PI * R;

function Gauge({ score, tone, label }) {
  const filled = ARC * score;
  return (
    <svg className="qm-gauge" viewBox="0 0 180 104" role="img" aria-label={`Bizalom: ${label}`} data-tone={tone}>
      <path d="M20,94 A70,70 0 0 1 160,94" className="qm-gauge__track" />
      <path
        d="M20,94 A70,70 0 0 1 160,94"
        className="qm-gauge__value"
        style={{ strokeDasharray: `${filled} ${ARC}` }}
      />
      {label.split(' ').length > 2 ? (
        <text x="90" y="74" className="qm-gauge__label">
          <tspan x="90">{label.split(' ').slice(0, 2).join(' ')}</tspan>
          <tspan x="90" dy="13">
            {label.split(' ').slice(2).join(' ')}
          </tspan>
        </text>
      ) : (
        <text x="90" y="84" className="qm-gauge__label">
          {label}
        </text>
      )}
    </svg>
  );
}

function CoverageRow({ band, version }) {
  const entry = band.version(version);
  const coverage = entry?.calibrated90;
  if (!coverage) return null;
  const toPct = (v) => `${(v * 100).toFixed(1)}%`;
  return (
    <div className="qm-coverage-row" data-honest={coverage.honest}>
      <span className="qm-coverage-row__label">{band.horizon} nap</span>
      <div className="qm-coverage-row__track" aria-hidden="true">
        <i className="qm-coverage-row__ci" style={{ left: toPct(coverage.ciLow), width: toPct(coverage.ciHigh - coverage.ciLow) }} />
        <i className="qm-coverage-row__nominal" style={{ left: toPct(coverage.nominal) }} />
        <i className="qm-coverage-row__rate" style={{ left: toPct(coverage.rate) }} />
      </div>
      <span className="qm-coverage-row__value">{formatRate(coverage.rate)}</span>
      <ExpertOnly>
        <span className="qm-coverage-row__raw">nyers: {formatRate(entry.raw90?.rate)}</span>
      </ExpertOnly>
    </div>
  );
}

/**
 * Bizalmi mérő: „Mennyire bízhatok most a modellben?” — a közzétett
 * kalibrációból és (ha van) az élő naplóból, köznyelvi indoklással.
 */
export default function TrustMeter({ ticker }) {
  const { calibration, assessment, version, published } = useTrust(ticker);

  return (
    <section className="qm-trust" aria-label="Bizalmi mérő">
      <header className="qm-trust__header">
        <h2>Mennyire bízhatok most a modellben?</h2>
        <p>
          {ticker ?? 'NVDA'} · az ár-előrejelzés 90 %-os <Term id="band">sávja</Term> — mennyire tartja, amit ígér
          {published ? ` (${version}).` : ' (közzétett teszt csak az NVDA-ra készült; itt a saját napló dönt).'}
        </p>
      </header>
      {!assessment ? (
        <p className="qm-trust__loading">Értékelés betöltése…</p>
      ) : (
        <div className="qm-trust__body">
          <Gauge score={assessment.score} tone={assessment.tone} label={assessment.label} />
          <ul className="qm-trust__reasons">
            {assessment.reasons.map((reason) => (
              <li key={reason.text} data-tone={reason.tone}>
                {reason.text}
              </li>
            ))}
          </ul>
          {calibration.data && calibration.data.bands.length > 0 && (
            <div className="qm-trust__coverage">
              <p className="qm-trust__coverage-title">
                Múltbeli <Term id="coverage">lefedettség</Term> · fehér vonal: vállalt 90 % · sáv: 95 %-os bizonytalanság
              </p>
              {calibration.data.bands.map((band) => (
                <CoverageRow key={band.key} band={band} version={version} />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
