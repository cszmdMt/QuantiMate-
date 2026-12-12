import { useClusterSignal } from '../../../app/providers/SceneProvider.jsx';
import { SIZING_STRATEGIES } from '../../../domain/models/BacktestReport.js';
import { formatReturn } from '../../../domain/policies/Formatters.js';
import { BacktestService } from '../../../services/BacktestService.js';
import EquityCurveChart from '../../../shared/charts/EquityCurveChart.jsx';
import EndpointState from '../../../shared/components/EndpointState.jsx';
import PageHeader from '../../../shared/components/PageHeader.jsx';
import SkeletonPreview from '../../../shared/components/SkeletonPreview.jsx';
import EquityRibbon3D from '../components/EquityRibbon3D.jsx';
import RiskMetricsGrid from '../components/RiskMetricsGrid.jsx';
import { useBacktest } from '../hooks/useBacktest.js';
import './BacktestPage.css';

const PREVIEW = [
  [
    { label: 'annual return' },
    { label: 'sharpe' },
    { label: 'sortino' },
    { label: 'calmar' },
    { label: 'max drawdown' },
    { label: 'cvar 95 %' },
  ],
  [{ label: 'equity curve vs benchmark', tall: true }],
];

/** Stratégia-szimuláció: pozícióméretezés (Merton vs. Conformal) és kockázati riport. */
export default function BacktestPage() {
  const { report, sizing, setSizing } = useBacktest();
  const data = report.data;
  useClusterSignal('backtest', report.status);

  return (
    <div className="qm-backtest">
      <PageHeader
        eyebrow="BACKTEST · POSITION SIZING"
        title="Strategy simulation"
        description={SIZING_STRATEGIES[sizing].description}
        actions={Object.values(SIZING_STRATEGIES).map((strategy) => (
          <button
            key={strategy.id}
            type="button"
            className="qm-dash-button"
            aria-pressed={strategy.id === sizing}
            onClick={() => setSizing(strategy.id)}
          >
            {strategy.label}
          </button>
        ))}
      />
      {report.status === 'success' ? (
        <>
          <RiskMetricsGrid metrics={data.metrics} />
          <section className="qm-backtest__chart">
            <header>
              <span>
                {data.strategy} · {data.period.start} → {data.period.end}
              </span>
              <span>
                total <strong>{formatReturn(data.totalReturn)}</strong>
                {data.benchmarkReturn !== null && <> · benchmark {formatReturn(data.benchmarkReturn)}</>}
              </span>
            </header>
            <EquityCurveChart equity={data.equity} benchmark={data.benchmark} />
          </section>
          <EquityRibbon3D report={data} />
        </>
      ) : (
        <EndpointState
          status={report.status}
          error={report.error}
          endpoint={`/api/v1${BacktestService.endpoint(sizing)}`}
          title="A backtest végpont még nem érhető el"
          description="Itt jelenik meg a kiválasztott pozícióméretezéssel futtatott stratégia kockázati riportja (éves hozam, Sharpe, Sortino, Calmar, MaxDD, VaR/CVaR) és a tőkegörbe a benchmarkhoz képest. A backtest futtatása háttérfeladatot igényel, ami még nem készült el."
          onRetry={report.retry}
        >
          <SkeletonPreview rows={PREVIEW} />
        </EndpointState>
      )}
      {report.status !== 'success' && report.status !== 'loading' && <EquityRibbon3D report={null} />}
    </div>
  );
}
