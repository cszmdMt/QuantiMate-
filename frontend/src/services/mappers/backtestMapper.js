import { ValidationError } from '../../core/errors/AppError.js';
import { BacktestReport, RiskMetrics } from '../../domain/models/BacktestReport.js';

/**
 * API-szerződés — `GET /api/v1/backtests/latest?sizing=merton|conformal`:
 * {
 *   "strategy": "V8.5 walk-forward", "sizing": "merton",
 *   "period": {"start": "2021-01-29", "end": "2025-11-12"},
 *   "metrics": {"annual_return": 0.0, "sharpe": 0.0, "sortino": 0.0, "calmar": 0.0,
 *               "max_drawdown": 0.0, "var_95": 0.0, "cvar_95": 0.0},
 *   "equity": [{"date": "2021-02-01", "value": 1.0}],
 *   "benchmark_equity": [{"date": "2021-02-01", "value": 1.0}] | null
 * }
 * A mutatók a quantimate `risk_report` kulcsainak felelnek meg.
 */
function toSeries(json, field) {
  if (json === null || json === undefined) return null;
  if (!Array.isArray(json)) throw new ValidationError(`Hibás idősor: ${field}`);
  return json.map((point) => Object.freeze({ date: point.date, value: point.value }));
}

export function toBacktestReport(json) {
  if (!json?.metrics) throw new ValidationError('Hibás backtest válasz.');
  const m = json.metrics;
  return new BacktestReport({
    strategy: json.strategy,
    sizing: json.sizing,
    period: Object.freeze({ start: json.period?.start, end: json.period?.end }),
    metrics: new RiskMetrics({
      annualReturn: m.annual_return,
      sharpe: m.sharpe,
      sortino: m.sortino,
      calmar: m.calmar,
      maxDrawdown: m.max_drawdown,
      var95: m.var_95,
      cvar95: m.cvar_95,
    }),
    equity: toSeries(json.equity, 'equity') ?? [],
    benchmark: toSeries(json.benchmark_equity, 'benchmark_equity'),
  });
}
