import { useLocation } from 'react-router-dom';
import { useClusterSignal } from '../../../app/providers/SceneProvider.jsx';
import EndpointState from '../../../shared/components/EndpointState.jsx';
import PageHeader from '../../../shared/components/PageHeader.jsx';
import JournalStatsPanel from '../components/JournalStatsPanel.jsx';
import TradeForm from '../components/TradeForm.jsx';
import { useTicker } from '../../../app/providers/TickerProvider.jsx';
import TradeTable from '../components/TradeTable.jsx';
import { useJournal } from '../hooks/useJournal.js';
import '../../tools/pages/RiskToolsPage.css';
import '../../backtest/pages/BacktestPage.css';
import './JournalPage.css';

/** Kereskedési napló: saját ügyletek rögzítése, lezárása és tanulságai. */
export default function JournalPage() {
  const journal = useJournal();
  const { state } = useLocation();
  const { ticker } = useTicker();
  useClusterSignal('data', journal.trades.status);

  return (
    <div className="qm-journal">
      <PageHeader
        eyebrow="TRADING JOURNAL"
        title="Kereskedési napló"
        description="Rögzítsd az ügyleteidet a stoppal együtt. A napló megmutatja, mennyire tartod a saját kockázati szabályaidat — ez a hosszú távú eredmény legfontosabb tényezője."
      />
      {journal.trades.status === 'error' ? (
        <EndpointState
          status="error"
          error={journal.trades.error}
          endpoint="/api/v1/journal/trades"
          title="A napló nem érhető el"
          onRetry={journal.trades.retry}
        />
      ) : (
        <div className="qm-journal__grid">
          <TradeForm initialDraft={state?.draft} defaultTicker={ticker} busy={journal.busy} onSubmit={journal.record} />
          {journal.error && <p className="qm-journal__error">{journal.error.message}</p>}
          {journal.stats.data && <JournalStatsPanel stats={journal.stats.data} />}
          <section className="qm-tool" aria-label="Ügyletek">
            <header className="qm-tool__header">
              <h2>Ügyletek</h2>
            </header>
            {journal.trades.data ? (
              <TradeTable trades={journal.trades.data} busy={journal.busy} onClose={journal.close} onRemove={journal.remove} />
            ) : (
              <p className="qm-journal__empty">Betöltés…</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
