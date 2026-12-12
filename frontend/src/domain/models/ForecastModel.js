/**
 * Valószínűségi előrejelzés domain modellje (tiszta JS).
 * Horizontonként kvantilisek (5–95 %) és konformálisan kalibrált sávok.
 */

export const QUANTILE_LEVELS = Object.freeze([0.05, 0.25, 0.5, 0.75, 0.95]);

export class HorizonForecast {
  constructor({ horizon, targetDate, quantiles, conformal }) {
    Object.assign(this, { horizon, targetDate, quantiles, conformal });
    Object.freeze(this);
  }

  get median() {
    return this.quantiles[0.5];
  }

  /** A 90 %-os sáv: a konformális kalibráció, ha van, különben a nyers kvantilisek. */
  get band90() {
    return this.conformal?.lower90 !== undefined
      ? [this.conformal.lower90, this.conformal.upper90]
      : [this.quantiles[0.05], this.quantiles[0.95]];
  }

  get band50() {
    return this.conformal?.lower50 !== undefined
      ? [this.conformal.lower50, this.conformal.upper50]
      : [this.quantiles[0.25], this.quantiles[0.75]];
  }

  get isCalibrated() {
    return this.conformal?.lower90 !== undefined;
  }
}

export class ForecastModel {
  constructor({ ticker, originDate, originPrice, modelVersion, mode = null, horizons }) {
    Object.assign(this, { ticker, originDate, originPrice, modelVersion, mode, horizons });
    Object.freeze(this);
  }

  /** A medián várható hozama az utolsó záróárhoz képest. */
  expectedReturn(horizonForecast) {
    if (!this.originPrice) return null;
    return horizonForecast.median / this.originPrice - 1;
  }

  /** A 90 %-os sáv relatív szélessége (bizonytalanság). */
  relativeWidth90(horizonForecast) {
    if (!this.originPrice) return null;
    const [lower, upper] = horizonForecast.band90;
    return (upper - lower) / this.originPrice;
  }
}
