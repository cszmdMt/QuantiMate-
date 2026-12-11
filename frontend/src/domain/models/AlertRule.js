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

/**
 * Szabályok kiértékelése a rendelkezésre álló jelekből. Ahol a szükséges
 * jel hiányzik, az eredmény `no_data` — a motor nem találgat.
 *
 * @param {AlertRule[]} rules
 * @param {{ regime?: {state: string, previous?: string}|null, earnings?: {daysUntil: number}|null,
 *           driftAlarm?: boolean|null, bandBreach?: boolean|null, volatility?: number|null }} signals
 */
export function evaluateAlerts(rules, signals) {
  return rules.map((rule) => {
    if (!rule.enabled) return { rule, status: 'disabled', message: 'Kikapcsolva.' };
    switch (rule.kind) {
      case 'regime_change': {
        const regime = signals.regime;
        if (!regime) return { rule, status: 'no_data', message: 'Nincs rezsim-adat (a napi összefoglaló végpontja még nem él).' };
        const turbulent = regime.state === 'turbulent';
        return turbulent
          ? { rule, status: 'triggered', message: 'A piac turbulens szakaszba lépett — óvatosabb pozícióméret javasolt.' }
          : { rule, status: 'quiet', message: 'A piac jelenleg nem turbulens.' };
      }
      case 'earnings_soon': {
        const earnings = signals.earnings;
        if (!earnings) return { rule, status: 'no_data', message: 'Nincs ismert gyorsjelentés-dátum.' };
        return earnings.daysUntil <= rule.threshold
          ? { rule, status: 'triggered', message: `${earnings.daysUntil} nap múlva gyorsjelentés — nagyobb kilengés várható.` }
          : { rule, status: 'quiet', message: `A gyorsjelentés ${earnings.daysUntil} nap múlva lesz.` };
      }
      case 'drift_alarm': {
        if (signals.driftAlarm === null || signals.driftAlarm === undefined) {
          return { rule, status: 'no_data', message: 'Az élő napló még nem érhető el.' };
        }
        return signals.driftAlarm
          ? { rule, status: 'triggered', message: 'Drift-riasztás: a modell becslései most kevésbé megbízhatók.' }
          : { rule, status: 'quiet', message: 'Nincs drift-riasztás.' };
      }
      case 'band_breach': {
        if (signals.bandBreach === null || signals.bandBreach === undefined) {
          return { rule, status: 'no_data', message: 'Nincs friss záróár és előrejelzési sáv az összevetéshez.' };
        }
        return signals.bandBreach
          ? { rule, status: 'triggered', message: 'A záróár kilépett a 90 %-os sávból — szokatlan mozgás.' }
          : { rule, status: 'quiet', message: 'A záróár a sávon belül van.' };
      }
      case 'volatility_above': {
        if (!(signals.volatility > 0)) return { rule, status: 'no_data', message: 'Nincs modell-becslés a várható ingadozásra.' };
        const pct = (signals.volatility * 100).toFixed(1);
        return signals.volatility > rule.threshold
          ? { rule, status: 'triggered', message: `A várható napi ingadozás ${pct} % — a küszöb fölött.` }
          : { rule, status: 'quiet', message: `A várható napi ingadozás ${pct} %.` };
      }
      default:
        return { rule, status: 'no_data', message: 'Ismeretlen szabálytípus.' };
    }
  });
}
