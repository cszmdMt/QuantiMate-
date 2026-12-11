import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../../../app/routes.js';
import { formatPrice, formatRate } from '../../../domain/policies/Formatters.js';
import { sizePosition } from '../../../domain/policies/PositionSizing.js';
import ExpertOnly from '../../../shared/components/ExpertOnly.jsx';
import Term from '../../../shared/components/Term.jsx';

const METHOD_TEXT = {
  stop: 'a stop-loss távolsága alapján',
  volatility: 'a várható ingadozás legrosszabb 5 %-a (CVaR) alapján',
};

/** Pozícióméret-kalkulátor: mekkora pozíció fér bele a vállalt kockázatba. */
export default function PositionSizer({ inputs, stopPrice, onClearStop }) {
  const [capital, setCapital] = useState('10000');
  const [riskPercent, setRiskPercent] = useState(1);
  const navigate = useNavigate();

  const result = useMemo(
    () =>
      sizePosition({
        capital: Number(String(capital).replace(',', '.')),
        riskFraction: riskPercent / 100,
        entryPrice: inputs.numericPrice ?? NaN,
        stopPrice: stopPrice ?? null,
        dailyVolatility: inputs.volatility,
        horizonDays: inputs.horizon,
      }),
    [capital, riskPercent, inputs.numericPrice, inputs.volatility, inputs.horizon, stopPrice],
  );
  const best = result.recommended;

  return (
    <section className="qm-tool" aria-label="Pozícióméret-kalkulátor">
      <header className="qm-tool__header">
        <h2>
          2 · <Term id="positionSize">Pozícióméret</Term>
        </h2>
        <p>Mekkora pozíciót vehetsz fel úgy, hogy egy rossz kimenetel ne vigyen el többet a vállaltnál?</p>
      </header>

      <div className="qm-fields">
        <label className="qm-field">
          <span>Tőke (USD)</span>
          <input inputMode="decimal" value={capital} onChange={(event) => setCapital(event.target.value)} />
        </label>
        <label className="qm-field qm-field--wide">
          <span>
            Ennyit kockáztatok ügyletenként: <strong>{riskPercent.toFixed(1)} %</strong>
          </span>
          <input
            type="range"
            min="0.25"
            max="5"
            step="0.25"
            value={riskPercent}
            onChange={(event) => setRiskPercent(Number(event.target.value))}
          />
          <small className="qm-field__hint">Sok profi kereskedő ügyletenként a tőke 0.5–2 %-át kockáztatja.</small>
        </label>
        <div className="qm-field">
          <span>
            <Term id="stopLoss">Stop-loss</Term>
          </span>
          <p className="qm-field__value">
            {stopPrice ? formatPrice(stopPrice) : 'nincs megadva'}
            {stopPrice && (
              <button type="button" className="qm-link-button" onClick={onClearStop}>
                törlés
              </button>
            )}
          </p>
          <small className="qm-field__hint">A 3. lépésben választhatsz javasolt szintet.</small>
        </div>
      </div>

      {!result.valid ? (
        <ul className="qm-tool__errors">
          {result.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : (
        <div className="qm-sizer">
          <div className="qm-sizer__hero">
            <span className="qm-sizer__shares">{best.shares.toLocaleString('hu-HU')}</span>
            <span className="qm-sizer__unit">db részvény</span>
            <span className="qm-sizer__value">
              ≈ {formatPrice(best.positionValue)} · a tőke {formatRate(best.capitalShare)}-a
            </span>
          </div>
          <div className="qm-sizer__gauge" aria-hidden="true">
            <i style={{ width: `${Math.min(100, best.capitalShare * 100)}%` }} />
          </div>
          <p className="qm-sizer__why">
            A javaslat {METHOD_TEXT[best.method]} készült. Rossz kimenetelnél a várható veszteség kb.{' '}
            <strong>{formatPrice(best.worstCaseLoss)}</strong> (a keret: {formatPrice(result.riskBudget)}).
          </p>
          <ExpertOnly>
            <table className="qm-sizer__table">
              <thead>
                <tr>
                  <th>módszer</th>
                  <th>veszteség/egység</th>
                  <th>darab</th>
                  <th>pozíció</th>
                </tr>
              </thead>
              <tbody>
                {[result.byStop, result.byVolatility].filter(Boolean).map((row) => (
                  <tr key={row.method} data-best={row === best}>
                    <td>{row.method === 'stop' ? 'stop-alapú' : <Term id="cvar">CVaR-alapú</Term>}</td>
                    <td>{formatRate(row.lossFraction)}</td>
                    <td>{row.shares}</td>
                    <td>{formatPrice(row.positionValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ExpertOnly>
          {best.shares > 0 && (
            <button
              type="button"
              className="qm-dash-button qm-sizer__journal"
              onClick={() =>
                navigate(ROUTES.journal, {
                  state: {
                    draft: {
                      ticker: inputs.ticker,
                      entryPrice: String(inputs.numericPrice),
                      quantity: String(best.shares),
                      stopPrice: stopPrice ? stopPrice.toFixed(2) : '',
                      notes: `Kockázati keret: ${riskPercent.toFixed(1)} %`,
                    },
                  },
                })
              }
            >
              RÖGZÍTÉS A NAPLÓBAN →
            </button>
          )}
          {result.warnings.length > 0 && (
            <ul className="qm-tool__warnings">
              {result.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
