import { useMemo, useState } from 'react';
import { formatPrice, formatRate, formatReturn } from '../../../domain/policies/Formatters.js';
import { probTouch, suggestLevels } from '../../../domain/policies/PriceLevels.js';
import ExpertOnly from '../../../shared/components/ExpertOnly.jsx';
import Term from '../../../shared/components/Term.jsx';
import PriceLadder, { PROFILE_COLORS } from './PriceLadder.jsx';

/**
 * Stop-loss és célár segéd: profilonként javasolt szintek annak
 * valószínűségével, hogy a normál ingadozás a tartási idő alatt eléri őket.
 */
export default function StopLossHelper({ inputs, selectedStop, onSelectStop }) {
  const [customStop, setCustomStop] = useState('');
  const price = inputs.numericPrice;
  const suggestions = useMemo(
    () => (price ? suggestLevels(price, inputs.volatility, inputs.horizon) : []),
    [price, inputs.volatility, inputs.horizon],
  );
  const custom = Number(String(customStop).replace(',', '.'));
  const customValid = price && custom > 0 && custom < price;
  const customTouch = customValid ? probTouch(custom, price, inputs.volatility, inputs.horizon) : null;

  return (
    <section className="qm-tool" aria-label="Stop-loss segéd">
      <header className="qm-tool__header">
        <h2>
          3 · <Term id="stopLoss">Stop-loss</Term> és célár
        </h2>
        <p>
          Hol legyen a stop, hogy ne a normál ingadozás üsse ki? A valószínűség azt mutatja, mekkora eséllyel éri el
          az ár a szintet {inputs.horizon} napon belül.
        </p>
      </header>

      {!price ? (
        <p className="qm-tool__empty">Add meg a belépési árat az 1. lépésben.</p>
      ) : (
        <div className="qm-stops">
          <div className="qm-stops__cards">
            {suggestions.map((s) => (
              <article key={s.id} className="qm-stop-card" style={{ '--profile': PROFILE_COLORS[s.id] }} data-selected={selectedStop === s.stop}>
                <header>
                  <h3>{s.label}</h3>
                  <span>{formatRate(s.stopTouchProbability)} esély a kiütésre</span>
                </header>
                <dl>
                  <div>
                    <dt>stop</dt>
                    <dd>
                      {formatPrice(s.stop)} <small>{formatReturn(s.stop / price - 1)}</small>
                    </dd>
                  </div>
                  <div>
                    <dt>cél</dt>
                    <dd>
                      {formatPrice(s.target)} <small>{formatReturn(s.target / price - 1)}</small>
                    </dd>
                  </div>
                </dl>
                <p>{s.description}</p>
                <button type="button" className="qm-dash-button" onClick={() => onSelectStop(s.stop)}>
                  {selectedStop === s.stop ? 'KIVÁLASZTVA' : 'EZT HASZNÁLOM'}
                </button>
              </article>
            ))}
          </div>

          <div className="qm-stops__side">
            <PriceLadder price={price} suggestions={suggestions} customStop={customValid ? custom : null} selectedStop={selectedStop} />
            <label className="qm-field">
              <span>Saját stop-szint kiértékelése</span>
              <input inputMode="decimal" value={customStop} placeholder="pl. 170" onChange={(event) => setCustomStop(event.target.value)} />
            </label>
            {customValid && (
              <p className="qm-stops__custom">
                Kb. <strong>{formatRate(customTouch)}</strong> eséllyel éri el az ár {inputs.horizon} napon belül.{' '}
                <button type="button" className="qm-link-button" onClick={() => onSelectStop(custom)}>
                  átveszem a kalkulátorba
                </button>
              </p>
            )}
            {customStop && !customValid && <p className="qm-stops__custom">A stop a belépési ár alatt legyen.</p>}
          </div>
        </div>
      )}

      <ExpertOnly
        fallback={
          <p className="qm-tool__method">
            A számítás a várható ingadozásból becsül; az irányt nem jósolja. Valós piacon a hirtelen esések (pl.
            gyorsjelentés) a becsültnél gyakoribbak lehetnek.
          </p>
        }
      >
        <p className="qm-tool__method">
          Módszer: driftmentes log-normális ár, napi σ = {formatRate(inputs.volatility)}, h = {inputs.horizon}; érintési
          valószínűség a tükrözési elvvel: P = 2·Φ(ln(L/P₀) / σ√h). A cél ugyanakkora log-távolság fölfelé, így
          érintési esélye megegyezik a stopéval. Vastag farkú eloszlásnál a valós kockázat nagyobb.
        </p>
      </ExpertOnly>
    </section>
  );
}
