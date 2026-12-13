import { useTicker } from '../../../app/providers/TickerProvider.jsx';
import { useClusterSignal } from '../../../app/providers/SceneProvider.jsx';
import { ForecastService } from '../../../services/ForecastService.js';
import EndpointState from '../../../shared/components/EndpointState.jsx';
import PageHeader from '../../../shared/components/PageHeader.jsx';
import SkeletonPreview from '../../../shared/components/SkeletonPreview.jsx';
import ForecastBandChart from '../../../shared/charts/ForecastBandChart.jsx';
import Term from '../../../shared/components/Term.jsx';
import { useLedger } from '../../ledger/hooks/useLedger.js';
import { ForecastNewsBadge } from '../../newscontext/components/NewsRiskBadge.jsx';
import HorizonForecastCard from '../components/HorizonForecastCard.jsx';
import ProbabilityTunnel3D from '../components/ProbabilityTunnel3D.jsx';
import { useForecast } from '../hooks/useForecast.js';
import './ForecastPage.css';


const PREVIEW = [
  [{ label: 'fan chart · median + 50 / 90 % bands', tall: true }],
  [{ label: '+1D · median · bands' }, { label: '+5D · median · bands' }, { label: '+21D · median · bands' }],
];

/** Valószínűségi előrejelzés 1/5/21 napra, kvantilis- és konformális sávokkal. */
export default function ForecastPage() {
  const { ticker } = useTicker();
  const forecast = useForecast(ticker);
  const data = forecast.data;
  // A napló múltbeli sávjai az alagút „múlt” szakaszához (ha nem érhető el, csak a jövő látszik).
  const ledger = useLedger(ticker);
  useClusterSignal('forecast', forecast.status);

  return (
    <div className="qm-forecast">
      <PageHeader
        eyebrow="FORECAST · QUANTILE + CONFORMAL"
        title={`${ticker} outlook`}
        description="Horizontonként (1, 5, 21 kereskedési nap) a medián előrejelzés és a kalibrált 50 / 90 %-os sávok."
        actions={
          <div className="qm-forecast__actions">
            <ForecastNewsBadge ticker={ticker} />
            {data && (
              <span className="qm-forecast__meta">
                {data.modelVersion} · origin {data.originDate}
                {data.mode && ` · ${data.mode === 'live' ? 'élő' : data.mode === 'catchup' ? 'pótolt' : 'visszamenőleges'}`}
              </span>
            )}
          </div>
        }
      />
      {forecast.status === 'success' ? (
        <>
          <section className="qm-forecast__chart">
            <ForecastBandChart forecast={data} />
            <div className="qm-forecast__legend" aria-hidden="true">
              <span><i className="is-median" /> median</span>
              <span><i className="is-band50" /> 50 % <Term id="band">band</Term></span>
              <span><i className="is-band90" /> 90 % <Term id="band">band</Term></span>
            </div>
          </section>
          <section className="qm-forecast__grid">
            {data.horizons.map((horizon) => (
              <HorizonForecastCard key={horizon.horizon} forecast={data} horizon={horizon} />
            ))}
          </section>
          <ProbabilityTunnel3D forecast={data} ledger={ledger.status === 'success' ? ledger.data : null} />
        </>
      ) : (
        <EndpointState
          status={forecast.status}
          error={forecast.error}
          endpoint={`/api/v1${ForecastService.endpoint(ticker)}`}
          title="Még nincs napi előrejelzés"
          description="Itt jelenik meg a legfrissebb napi előrejelzés: a medián és a konformálisan kalibrált sávok horizontonként. A napi előrejelző feladat első futása után töltődik fel."
          onRetry={forecast.retry}
        >
          <SkeletonPreview rows={PREVIEW} />
        </EndpointState>
      )}
      {forecast.status !== 'success' && forecast.status !== 'loading' && <ProbabilityTunnel3D forecast={null} ledger={null} />}
    </div>
  );
}
