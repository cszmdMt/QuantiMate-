/** A napi összefoglaló domain modellje (tiszta JS). */

/**
 * A HMM-rezsimek (a mag saját címkéi szerint). A „tendencia” állapot statisztikai
 * klaszter a múltbeli hozam- és ingadozásmintából — NEM irányjóslat.
 */
export const REGIME_STATES = Object.freeze({
  calm: { label: 'NYUGODT', tone: 'ok', sizing: 1 },
  normal: { label: 'ÁTLAGOS', tone: 'none', sizing: 1 },
  trend_up: { label: 'EMELKEDŐ SZAKASZ', tone: 'none', sizing: 1 },
  trend_down: { label: 'CSÖKKENŐ SZAKASZ', tone: 'watch', sizing: 1 },
  turbulent: { label: 'TURBULENS', tone: 'alert', sizing: 0.5 },
});

export class BriefingHorizon {
  constructor({ horizon, median, lower90, upper90, lower50, upper50 }) {
    Object.assign(this, { horizon, median, lower90, upper90, lower50, upper50 });
    Object.freeze(this);
  }
}

export class MarketBriefing {
  constructor({ ticker, asOf, lastClose, modelVersion, mode = null, regime, volatility, horizons, events }) {
    Object.assign(this, { ticker, asOf, lastClose, modelVersion, mode, regime, volatility, horizons, events });
    Object.freeze(this);
  }

  horizon(days) {
    return this.horizons.find((h) => h.horizon === days) ?? null;
  }

  get nextEarnings() {
    return this.events.filter((e) => e.type === 'earnings').sort((a, b) => a.daysUntil - b.daysUntil)[0] ?? null;
  }

  get regimeInfo() {
    return REGIME_STATES[this.regime?.state] ?? null;
  }
}
