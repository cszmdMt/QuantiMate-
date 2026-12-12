import { formatRate } from '../../../domain/policies/Formatters.js';
import Term from '../../../shared/components/Term.jsx';
import { HORIZONS, VOLATILITY_PRESETS } from '../hooks/useRiskInputs.js';

/** Közös bemenetek: belépési ár, tartási idő és a várható ingadozás forrása. */
export default function RiskInputsPanel({ inputs }) {
  return (
    <section className="qm-tool qm-tool--inputs" aria-label="Alapadatok">
      <header className="qm-tool__header">
        <h2>1 · Alapadatok</h2>
        <p>{inputs.ticker} · minden számítás vételi (long) pozícióra</p>
      </header>
      <div className="qm-fields">
        <label className="qm-field">
          <span>Belépési ár (USD)</span>
          <input
            inputMode="decimal"
            value={inputs.price}
            placeholder={inputs.suggestedPrice ? inputs.suggestedPrice.toFixed(2) : 'pl. 180.50'}
            onChange={(event) => inputs.setPrice(event.target.value)}
          />
          {inputs.suggestedPrice && String(inputs.suggestedPrice.toFixed(2)) !== inputs.price && (
            <button type="button" className="qm-link-button qm-field__suggest" onClick={() => inputs.setPrice(inputs.suggestedPrice.toFixed(2))}>
              utolsó záró átvétele: {inputs.suggestedPrice.toFixed(2)} USD
            </button>
          )}
        </label>
        <div className="qm-field">
          <span>Tartási idő</span>
          <div className="qm-segmented" role="group" aria-label="Tartási idő">
            {HORIZONS.map((h) => (
              <button key={h} type="button" aria-pressed={inputs.horizon === h} onClick={() => inputs.setHorizon(h)}>
                {h} nap
              </button>
            ))}
          </div>
        </div>
        <div className="qm-field qm-field--wide">
          <span>
            Várható napi <Term id="volatility">ingadozás</Term>
          </span>
          <div className="qm-vol-source">
            <button
              type="button"
              className="qm-vol-source__model"
              aria-pressed={inputs.volatilitySource === 'model'}
              disabled={!inputs.modelAvailable}
              onClick={() => inputs.setUseModel(true)}
              title={inputs.modelAvailable ? 'A modell előrejelzési sávjából' : 'A modell-előrejelzés még nem érhető el'}
            >
              MODELL {inputs.modelAvailable ? '' : '· nem elérhető'}
            </button>
            <div className="qm-segmented" role="group" aria-label="Saját becslés">
              {VOLATILITY_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={inputs.volatilitySource === 'manual' && inputs.manualVolatility === preset.value}
                  onClick={() => {
                    inputs.setUseModel(false);
                    inputs.setManualVolatility(preset.value);
                  }}
                >
                  {preset.label} {formatRate(preset.value)}
                </button>
              ))}
            </div>
            <label className="qm-field__inline">
              saját:
              <input
                inputMode="decimal"
                value={(inputs.manualVolatility * 100).toFixed(1)}
                onChange={(event) => {
                  const value = Number(event.target.value.replace(',', '.')) / 100;
                  if (value > 0 && value < 0.5) {
                    inputs.setUseModel(false);
                    inputs.setManualVolatility(value);
                  }
                }}
                aria-label="Saját napi ingadozás százalékban"
              />
              %
            </label>
          </div>
          <small className="qm-field__hint">
            Használt érték: <strong>{formatRate(inputs.volatility)}</strong> naponta ·{' '}
            {inputs.volatilitySource === 'model' ? 'a modell 90 %-os sávjából' : 'saját becslésed alapján'}
          </small>
        </div>
      </div>
    </section>
  );
}
