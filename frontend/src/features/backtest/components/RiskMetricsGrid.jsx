import { formatNumber, formatReturn } from '../../../domain/policies/Formatters.js';
import { drawdownSeverity, sharpeSeverity } from '../../../domain/policies/RiskSeverityPolicy.js';

/** A risk_report mutatói csempékben, súlyossági színezéssel. */
export default function RiskMetricsGrid({ metrics }) {
  const tiles = [
    { label: 'annual return', value: formatReturn(metrics.annualReturn) },
    { label: 'sharpe', value: formatNumber(metrics.sharpe), severity: sharpeSeverity(metrics.sharpe) },
    { label: 'sortino', value: formatNumber(metrics.sortino) },
    { label: 'calmar', value: formatNumber(metrics.calmar) },
    { label: 'max drawdown', value: formatReturn(metrics.maxDrawdown), severity: drawdownSeverity(metrics.maxDrawdown) },
    { label: 'VaR 95 %', value: formatReturn(-Math.abs(metrics.var95)) },
    { label: 'CVaR 95 %', value: formatReturn(-Math.abs(metrics.cvar95)) },
  ];
  return (
    <section className="qm-metrics" aria-label="Kockázati mutatók">
      {tiles.map((tile) => (
        <div key={tile.label} className="qm-metric" data-severity={tile.severity ?? 'none'}>
          <span className="qm-metric__label">{tile.label}</span>
          <span className="qm-metric__value">{tile.value}</span>
        </div>
      ))}
    </section>
  );
}
