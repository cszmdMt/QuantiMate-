/** Értesítési szabályok és kiértékelésük (tiszta JS). */

export const ALERT_KINDS = Object.freeze({
  regime_change: {
    label: 'Turbulens piac',
    description: 'Szólj, ha a piaci rezsim nyugodtból turbulensre vált.',
    threshold: null,
  },
  earnings_soon: {
    label: 'Közelgő gyorsjelentés',
    description: 'Szólj, ha a gyorsjelentésig ennyi nap vagy kevesebb van hátra.',
    threshold: { unit: 'nap', placeholder: '3', toApi: (v) => v, fromApi: (v) => v },
  },
  drift_alarm: {
    label: 'Modell-drift',
    description: 'Szólj, ha a piac eltér attól, amin a modell tanult (PSI/CUSUM riasztás).',
    threshold: null,
  },
  band_breach: {
    label: 'Kilépés a sávból',
    description: 'Szólj, ha a záróár kilép a 90 %-os előrejelzési sávból.',
    threshold: null,
  },
  volatility_above: {
    label: 'Magas ingadozás',
    description: 'Szólj, ha a várható napi ingadozás e küszöb fölé megy.',
    threshold: { unit: '%', placeholder: '3', toApi: (v) => v / 100, fromApi: (v) => v * 100 },
  },
});

export class AlertRule {
  constructor({ id, kind, ticker, threshold, channel, enabled, createdAt }) {
    Object.assign(this, { id, kind, ticker, threshold, channel, enabled, createdAt });
    Object.freeze(this);
  }

  get definition() {
    return ALERT_KINDS[this.kind];
  }

  get thresholdLabel() {
    const spec = this.definition?.threshold;
    if (!spec || this.threshold === null) return null;
    const value = spec.fromApi(this.threshold);
    return `${Number.isInteger(value) ? value : value.toFixed(1)} ${spec.unit}`;
  }
}
