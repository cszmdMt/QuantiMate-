import { shortHash } from '../../../domain/policies/Formatters.js';
import { SERIES_COLORS } from './PairLossChart.jsx';

/** Összesítő sáv: verziónként hány sávban kisebb az átlagos veszteség + protokoll-adatok. */
export default function ExperimentScoreboard({ comparison }) {
  const { run } = comparison;
  const { wins, ties, total } = comparison.scoreboard;

  return (
    <section className="qm-scoreboard" aria-label="Összesítés">
      <div className="qm-scoreboard__wins">
        {run.versions.map((version) => (
          <div key={version} className="qm-scoreboard__item">
            <span className="qm-scoreboard__value" style={{ color: SERIES_COLORS[version] }}>
              {wins[version] ?? 0}
              <small>/{total}</small>
            </span>
            <span className="qm-scoreboard__label">{version} lower loss</span>
          </div>
        ))}
        <div className="qm-scoreboard__item">
          <span className="qm-scoreboard__value">
            {ties}
            <small>/{total}</small>
          </span>
          <span className="qm-scoreboard__label">ties</span>
        </div>
      </div>
      <dl className="qm-scoreboard__meta">
        <div>
          <dt>schema</dt>
          <dd>{run.schemaVersion}</dd>
        </div>
        <div>
          <dt>date pairs</dt>
          <dd>{run.datePairs}</dd>
        </div>
        <div>
          <dt>seeds</dt>
          <dd>{run.seeds}</dd>
        </div>
        <div>
          <dt>snapshot</dt>
          <dd title={run.snapshotIds.join('\n')}>{shortHash(run.snapshotIds[0])}</dd>
        </div>
      </dl>
    </section>
  );
}
