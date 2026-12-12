import { useClusterSignal } from '../../../app/providers/SceneProvider.jsx';
import ExpertOnly from '../../../shared/components/ExpertOnly.jsx';
import PageHeader from '../../../shared/components/PageHeader.jsx';
import BandComparisonCard from '../../experiments/components/BandComparisonCard.jsx';
import BoostingForestHero from '../../experiments/components/BoostingForestHero.jsx';
import ExperimentGalaxies3D from '../../experiments/components/ExperimentGalaxies3D.jsx';
import ExperimentScoreboard from '../../experiments/components/ExperimentScoreboard.jsx';
import SelectionFlow from '../../experiments/components/SelectionFlow.jsx';
import { SERIES_COLORS } from '../../experiments/components/PairLossChart.jsx';
import DashboardState from '../components/DashboardState.jsx';
import { useDashboard } from '../hooks/useDashboard.js';
import './DashboardPage.css';

/** Az első valódi dashboard nézet: a közzétett V8 vs. V8.5 kísérletek összevetése. */
export default function DashboardPage() {
  const { runs, comparison, selection, selectedRunId, selectRun } = useDashboard();
  const data = comparison.data;
  useClusterSignal('experiments', comparison.status);
  const pending = runs.status !== 'success' ? runs : comparison.status !== 'success' && !data ? comparison : null;

  return (
    <div className="qm-dash">
      <PageHeader
        eyebrow="EXPERIMENTS · REPEATED WALK-FORWARD"
        title="V8 vs V8.5"
        description="A közzétett, ismételt walk-forward kísérletek összevetése sávonként (célváltozó × horizont)."
        actions={
          runs.data &&
          runs.data.map((run) => (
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
          ))
        }
      />

      {pending ? (
        <DashboardState status={pending.status} error={pending.error} onRetry={pending.retry} />
      ) : (
        <>
          {selection.status === 'success' && <BoostingForestHero selection={selection.data} />}
          <ExperimentScoreboard comparison={data} />
          <ExperimentGalaxies3D comparison={data} />
          {selection.status === 'success' && (
            <ExpertOnly
              fallback={
                <p className="qm-dash__plain">
                  Röviden: az árnál a modell szinte mindig a „holnap is annyi lesz” becslést választotta, mert nem talált
                  jobbat; az ingadozás (volatilitás) becslésében viszont a fák átlagosan kicsivel (kb. 1–2 %-kal)
                  pontosabbak voltak a referenciánál. A részletes folyamábrát haladó módban látod.
                </p>
              }
            >
              <SelectionFlow key={selection.data.runId} selection={selection.data} />
            </ExpertOnly>
          )}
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
    </div>
  );
}
