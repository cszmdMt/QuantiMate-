import { Link } from 'react-router-dom';
import { ROUTES } from '../../../app/routes.js';
import BandComparisonCard from '../../experiments/components/BandComparisonCard.jsx';
import ExperimentScoreboard from '../../experiments/components/ExperimentScoreboard.jsx';
import { SERIES_COLORS } from '../../experiments/components/PairLossChart.jsx';
import DashboardState from '../components/DashboardState.jsx';
import { useDashboard } from '../hooks/useDashboard.js';
import './DashboardPage.css';

/** Az első valódi dashboard nézet: a közzétett V8 vs. V8.5 kísérletek összevetése. */
export default function DashboardPage() {
  const { runs, comparison, selectedRunId, selectRun } = useDashboard();
  const data = comparison.data;
  const pending = runs.status !== 'success' ? runs : comparison.status !== 'success' && !data ? comparison : null;

  return (
    <main className="qm-dash">
      <header className="qm-dash__header">
        <Link to={ROUTES.landing} className="qm-dash__brand" aria-label="Vissza a kezdőoldalra">
          <span className="qm-dash__brand-name">QUANTIMATE</span>
          <span className="qm-dash__brand-sub">← network</span>
        </Link>
        <div className="qm-dash__heading">
          <p className="qm-dash__eyebrow">EXPERIMENTS · REPEATED WALK-FORWARD</p>
          <h1 className="qm-dash__title">V8 vs V8.5</h1>
        </div>
        {runs.data && (
          <nav className="qm-dash__runs" aria-label="Kísérleti futások">
            {runs.data.map((run) => (
              <button
                key={run.id}
                type="button"
                className="qm-dash-button"
                aria-pressed={run.id === selectedRunId}
                onClick={() => selectRun(run.id)}
                title={run.title}
              >
                {run.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {pending ? (
        <DashboardState status={pending.status} error={pending.error} onRetry={pending.retry} />
      ) : (
        <>
          <ExperimentScoreboard comparison={data} />
          <div className="qm-dash__legend" aria-hidden="true">
            {data.run.versions.map((version) => (
              <span key={version}>
                <i style={{ background: SERIES_COLORS[version] }} /> {version}
              </span>
            ))}
            <span>
              <i className="is-dashed" /> reference
            </span>
          </div>
          <section className="qm-dash__grid" aria-busy={comparison.status === 'loading'}>
            {data.bands.map((band) => (
              <BandComparisonCard key={band.key} band={band} versions={data.run.versions} />
            ))}
          </section>
          <p className="qm-dash__note">
            Leíró összevetés a közzétett ensemble-átlagokból ({data.run.datePairs} dátumpár × {data.run.seeds} seed). A
            „lower” jelzés a kisebb átlagos veszteséget jelenti, nem szignifikanciatesztet.
          </p>
        </>
      )}
    </main>
  );
}
