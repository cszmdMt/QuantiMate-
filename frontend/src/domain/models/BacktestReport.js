/** Backtest-riport domain modellje: pozícióméretezés, kockázati mutatók, tőkegörbe. */

export const SIZING_STRATEGIES = Object.freeze({
  merton: { id: 'merton', label: 'MERTON', description: 'Merton-féle optimális arány a várható hozam és variancia alapján' },
  conformal: { id: 'conformal', label: 'CONFORMAL', description: 'A konformális sáv szélességével skálázott, CVaR-korlátos pozíció' },
});

export class RiskMetrics {
  constructor({ annualReturn, sharpe, sortino, calmar, maxDrawdown, var95, cvar95 }) {
    Object.assign(this, { annualReturn, sharpe, sortino, calmar, maxDrawdown, var95, cvar95 });
    Object.freeze(this);
  }
}

export class BacktestReport {
  constructor({ strategy, sizing, period, metrics, equity, benchmark }) {
    Object.assign(this, { strategy, sizing, period, metrics, equity, benchmark });
    Object.freeze(this);
  }

  get totalReturn() {
    if (this.equity.length < 2) return null;
    return this.equity.at(-1).value / this.equity[0].value - 1;
  }

  get benchmarkReturn() {
    if (!this.benchmark || this.benchmark.length < 2) return null;
    return this.benchmark.at(-1).value / this.benchmark[0].value - 1;
  }
}
