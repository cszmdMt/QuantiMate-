import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTicker } from '../../../app/providers/TickerProvider.jsx';
import { useClusterSignal } from '../../../app/providers/SceneProvider.jsx';
import { BriefingService } from '../../../services/BriefingService.js';
import EndpointState from '../../../shared/components/EndpointState.jsx';
import PageHeader from '../../../shared/components/PageHeader.jsx';
import SkeletonPreview from '../../../shared/components/SkeletonPreview.jsx';
import WhyPanel from '../../explain/components/WhyPanel.jsx';
import NewsContextPanel from '../../newscontext/components/NewsContextPanel.jsx';
import TrustMeter from '../../trust/components/TrustMeter.jsx';
import BriefingHeadline from '../components/BriefingHeadline.jsx';
import QuickActions from '../components/QuickActions.jsx';
import RangeCards from '../components/RangeCards.jsx';
import VolatilityTerrain3D from '../components/VolatilityTerrain3D.jsx';
import { useBriefing } from '../hooks/useBriefing.js';
import './BriefingPage.css';

const PREVIEW = [
  [{ label: 'a nap főmondata · várható mozgás köznyelven', tall: true }],
  [{ label: 'holnap · 50 / 90 % tartomány' }, { label: '5 nap · tartomány' }, { label: '21 nap · tartomány' }],
  [{ label: 'piaci rezsim' }, { label: 'közelgő gyorsjelentés' }],
];

/** „Mi a helyzet ma?” — a Kezdés utáni első oldal. */
export default function BriefingPage() {
  const { ticker } = useTicker();
  const location = useLocation();
  const briefing = useBriefing(ticker);
  useClusterSignal('regimes', briefing.status);

  useEffect(() => {
    if (location.hash !== '#news-context') return;
    const target = document.getElementById('news-context');
    if (!target) return;
    const reduced = document.documentElement.dataset.motion === 'reduced';
    target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }, [location.hash]);

  return (
    <div className="qm-briefing">
      <PageHeader
        eyebrow={`DAILY BRIEFING · ${ticker}`}
        title="Mi a helyzet ma?"
        description="A nap összefoglalója köznyelven: mekkora mozgás várható, milyen a piac hangulata, és jön-e olyan esemény, ami megnöveli a kockázatot."
      />
      {briefing.status === 'success' ? (
        <>
          <BriefingHeadline briefing={briefing.data} />
          <RangeCards briefing={briefing.data} />
        </>
      ) : (
        <EndpointState
          status={briefing.status}
          error={briefing.error}
          endpoint={`/api/v1${BriefingService.endpoint(ticker)}`}
          title="Még nincs napi előrejelzés"
          description="Ide kerül a nap főmondata (várható tartomány 1, 5 és 21 napra). A napi előrejelző feladat első futása után jelenik meg — addig a lenti eszközök és a bizalmi mérő a közzétett eredményekből működik."
          onRetry={briefing.retry}
        >
          <SkeletonPreview rows={PREVIEW} />
        </EndpointState>
      )}
      <NewsContextPanel ticker={ticker} />
      <QuickActions />
      <VolatilityTerrain3D ticker={ticker} />
      <div className="qm-briefing__insights">
        <TrustMeter ticker={ticker} />
        <WhyPanel ticker={ticker} />
      </div>
    </div>
  );
}
