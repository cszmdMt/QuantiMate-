import { formatNumber, formatPrice, formatRate } from '../../../domain/policies/Formatters.js';
import ExpertOnly from '../../../shared/components/ExpertOnly.jsx';

/** A napló összesítése és a belőle levont, köznyelvi tanulságok. */
export default function JournalStatsPanel({ stats }) {
  const tiles = [
    { label: 'ügyletek', value: `${stats.total}`, detail: `${stats.open} nyitott · ${stats.closed} lezárt` },
    { label: 'nyerési arány', value: formatRate(stats.winRate), detail: `${stats.wins} nyerő · ${stats.losses} vesztes` },
    { label: 'összes eredmény', value: formatPrice(stats.totalPnl), tone: stats.totalPnl > 0 ? 'ok' : stats.totalPnl < 0 ? 'alert' : 'none' },
    { label: 'stoppal kötött', value: formatRate(stats.withStopShare), tone: stats.withStopShare !== null && stats.withStopShare < 0.5 ? 'watch' : 'none' },
  ];
  const expertTiles = [
    { label: 'átlagos R', value: stats.averageR === null ? '—' : `${formatNumber(stats.averageR, 2)}R` },
    { label: 'profit factor', value: formatNumber(stats.profitFactor, 2) },
    { label: 'legnagyobb veszteség', value: formatPrice(stats.largestLoss) },
  ];

  const lessons = [...stats.notes];
  if (stats.hasClosedTrades && stats.averageR !== null && stats.averageR > 0 && stats.winRate !== null && stats.winRate < 0.5) {
    lessons.push('Kevesebbszer nyersz, mint veszítesz, de a nyerők nagyobbak — ez fenntartható, ha tartod a stopokat.');
  }
  if (stats.closed > 0 && stats.closed < 20) {
    lessons.push(`Még csak ${stats.closed} lezárt ügylet van — ennyiből a mutatók erősen véletlenszerűek.`);
  }

  return (
    <section className="qm-tool" aria-label="Összesítés">
      <header className="qm-tool__header">
        <h2>Összesítés</h2>
        <p>A saját fegyelmed tükre — nem a piacé.</p>
      </header>
      <div className="qm-journal__tiles">
        {tiles.map((tile) => (
          <div key={tile.label} className="qm-metric" data-severity={tile.tone ?? 'none'}>
            <span className="qm-metric__label">{tile.label}</span>
            <span className="qm-metric__value">{tile.value}</span>
            {tile.detail && <span className="qm-journal__detail">{tile.detail}</span>}
          </div>
        ))}
        <ExpertOnly>
          {expertTiles.map((tile) => (
            <div key={tile.label} className="qm-metric">
              <span className="qm-metric__label">{tile.label}</span>
              <span className="qm-metric__value">{tile.value}</span>
            </div>
          ))}
        </ExpertOnly>
      </div>
      {lessons.length > 0 && (
        <ul className="qm-tool__warnings">
          {lessons.map((lesson) => (
            <li key={lesson}>{lesson}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
