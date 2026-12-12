/**
 * A napló volatilitás-felülete: naponként (sor) a horizontonkénti napi sigma
 * (oszlop), a vol-arány, a PSI és — ahol rögzítették — a rezsim.
 */
export class VolatilitySurface {
  /**
   * @param {{ ticker: string, horizons: number[], days: {
   *   originDate: string, mode: string|null, sigma: (number|null)[], volRatio: number|null,
   *   psi: number|null, regime: { state: string, label: string, probability: number|null }|null }[] }} props
   */
  constructor({ ticker, horizons, days }) {
    this.ticker = ticker;
    this.horizons = Object.freeze([...horizons]);
    this.days = Object.freeze(days.map((day) => Object.freeze(day)));
    Object.freeze(this);
  }

  get isEmpty() {
    return this.days.length === 0 || this.horizons.length === 0;
  }

  /** Van-e legalább egy napnál rögzített rezsim. */
  get hasRegimes() {
    return this.days.some((day) => day.regime !== null);
  }

  /** A legnagyobb rögzített sigma (a színskála és a magasság normálásához). */
  get maxSigma() {
    let max = 0;
    for (const day of this.days) for (const value of day.sigma) if (Number.isFinite(value) && value > max) max = value;
    return max;
  }
}
