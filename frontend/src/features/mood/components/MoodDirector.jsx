import { useEffect, useMemo } from 'react';
import { useScene } from '../../../app/providers/SceneProvider.jsx';
import { useTicker } from '../../../app/providers/TickerProvider.jsx';
import { sceneMood } from '../../../domain/policies/SceneMood.js';
import { useBriefing } from '../../briefing/hooks/useBriefing.js';
import { useTrust } from '../../trust/hooks/useTrust.js';

/**
 * Láthatatlan „rendező”: a kiválasztott ticker napi összefoglalójából (rezsim,
 * ingadozás a megszokotthoz képest) és a bizalmi szintből hangolja a háttér
 * hangulatát. Hiányzó adatnál a hangulat semleges marad.
 */
export default function MoodDirector() {
  const { scene } = useScene();
  const { ticker } = useTicker();
  const briefing = useBriefing(ticker);
  const { assessment } = useTrust(ticker);

  const regime = briefing.status === 'success' ? briefing.data.regime?.state ?? null : null;
  const vsTypical = briefing.status === 'success' ? briefing.data.volatility?.vsTypical ?? null : null;
  const trust = assessment?.level ?? null;
  const mood = useMemo(() => sceneMood({ regime, vsTypical, trust }), [regime, vsTypical, trust]);

  useEffect(() => {
    if (!scene) return;
    scene.setMood(mood);
    document.documentElement.dataset.mood = mood.tone;
  }, [scene, mood]);

  return null;
}
