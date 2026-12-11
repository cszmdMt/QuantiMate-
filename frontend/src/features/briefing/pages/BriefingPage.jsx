import { useClusterSignal } from '../../../app/providers/SceneProvider.jsx';
import { BriefingService } from '../../../services/BriefingService.js';
import EndpointState from '../../../shared/components/EndpointState.jsx';
import PageHeader from '../../../shared/components/PageHeader.jsx';
import SkeletonPreview from '../../../shared/components/SkeletonPreview.jsx';
import WhyPanel from '../../explain/components/WhyPanel.jsx';
import TrustMeter from '../../trust/components/TrustMeter.jsx';
import BriefingHeadline from '../components/BriefingHeadline.jsx';
import QuickActions from '../components/QuickActions.jsx';
import RangeCards from '../components/RangeCards.jsx';
import { useBriefing } from '../hooks/useBriefing.js';
import './BriefingPage.css';

const TICKER = 'NVDA';
const PREVIEW = [
  [{ label: 'a nap főmondata · várható mozgás köznyelven', tall: true }],
  [{ label: 'holnap · 50 / 90 % tartomány' }, { label: '5 nap · tartomány' }, { label: '21 nap · tartomány' }],
  [{ label: 'piaci rezsim' }, { label: 'közelgő gyorsjelentés' }],
];

/** „Mi a helyzet ma?” — a Kezdés utáni első oldal. */
export default function BriefingPage() {
  const briefing = useBriefing(TICKER);
  useClusterSignal('regimes', briefing.status);

  return (
    <div className="qm-briefing">
      <PageHeader
        eyebrow={`DAILY BRIEFING · ${TICKER}`}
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
          endpoint={`/api/v1${BriefingService.endpoint(TICKER)}`}
          title="A napi összefoglaló még nem érhető el"
          description="Ide kerül a nap főmondata (pl. várható tartomány 5 napra), a piaci rezsim és a közelgő gyorsjelentés. Ehhez napi adatgyűjtés és előrejelzés kell, ami a backendben még nem fut — addig a lenti eszközök és a bizalmi mérő a közzétett eredményekből működik."
          onRetry={briefing.retry}
        >
          <SkeletonPreview rows={PREVIEW} />
        </EndpointState>
      )}
      <QuickActions />
      <div className="qm-briefing__insights">
        <TrustMeter />
        <WhyPanel ticker={TICKER} />
      </div>
    </div>
  );
}
