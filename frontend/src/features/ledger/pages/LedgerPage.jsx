import { useTicker } from '../../../app/providers/TickerProvider.jsx';
import { useClusterSignal } from '../../../app/providers/SceneProvider.jsx';
import { LedgerService } from '../../../services/LedgerService.js';
import DriftCusumChart from '../../../shared/charts/DriftCusumChart.jsx';
import EndpointState from '../../../shared/components/EndpointState.jsx';
import PageHeader from '../../../shared/components/PageHeader.jsx';
import SkeletonPreview from '../../../shared/components/SkeletonPreview.jsx';
import TrustMeter from '../../trust/components/TrustMeter.jsx';
import HashChain3D from '../components/HashChain3D.jsx';
import LedgerStatusCards from '../components/LedgerStatusCards.jsx';
import LedgerTable from '../components/LedgerTable.jsx';
import { useLedger } from '../hooks/useLedger.js';
import '../../tools/pages/RiskToolsPage.css';
import './LedgerPage.css';

const PREVIEW = [
  [{ label: 'hash chain · intact / broken' }, { label: '85 % band coverage · wilson ci' }, { label: 'feature drift · psi' }],
  [{ label: 'cusum statistic · alarm threshold', tall: true }],
  [{ label: 'recent entries · sha-256 chain' }],
];

/** Élő predikciós napló: integritás, lefedettség és drift-monitor. */
export default function LedgerPage() {
  const { ticker } = useTicker();
  const ledger = useLedger(ticker);
  const data = ledger.data;
  useClusterSignal('ledger', ledger.status);

  return (
    <div className="qm-ledger">
      <PageHeader
        eyebrow="LEDGER · SHA-256 · DRIFT MONITOR"
        title="Live prediction ledger"
        description="Minden napi előrejelzés hash-láncolt naplóba kerül: a lánc sértetlensége, a realizált értékek sáv-lefedettsége és a jellemzők eloszlásának eltolódása (PSI, CUSUM) egy helyen."
      />
      <TrustMeter ticker={ticker} />
      {ledger.status === 'success' ? (
        <>
          <LedgerStatusCards ledger={data} />
          <HashChain3D ledger={data} />
          {data.drift && data.drift.cusum.length > 1 && (
            <section className="qm-ledger__panel">
              <header>
                <span>CUSUM · loss drift</span>
                <span data-alarm={data.hasCusumAlarm}>
                  {data.hasCusumAlarm
                    ? `FRISS RIASZTÁS (#${data.drift.alarmAt})`
                    : data.hadCusumAlarm
                      ? `nincs friss riasztás · korábban ${data.drift.alarmCount}×`
                      : 'nincs riasztás'}
                </span>
              </header>
              <DriftCusumChart cusum={data.drift.cusum} threshold={data.drift.threshold} alarmAt={data.drift.alarmAt} />
            </section>
          )}
          <section className="qm-ledger__panel">
            <header>
              <span>Recent entries</span>
              <span>{data.entries.length} total</span>
            </header>
            {data.entries.length > 0 ? <LedgerTable entries={data.entries} /> : <p className="qm-ledger__empty">A napló még üres.</p>}
          </section>
        </>
      ) : (
        <EndpointState
          status={ledger.status}
          error={ledger.error}
          endpoint={`/api/v1${LedgerService.endpoint()}?ticker=${ticker}`}
          title="A napló még üres"
          description="Itt jelenik meg az élő predikciós napló: a SHA-256 hash-lánc ellenőrzése, a 90 %-os sáv lefedettsége Wilson-intervallummal, valamint a PSI és CUSUM drift-jelzések. A napi előrejelző feladat első futása után töltődik fel."
          onRetry={ledger.retry}
        >
          <SkeletonPreview rows={PREVIEW} />
        </EndpointState>
      )}
      {ledger.status !== 'success' && ledger.status !== 'loading' && <HashChain3D ledger={null} />}
    </div>
  );
}
