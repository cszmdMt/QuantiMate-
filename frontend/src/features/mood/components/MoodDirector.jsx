import { useEffect, useMemo, useState } from 'react';
import { useScene } from '../../../app/providers/SceneProvider.jsx';
import { useTicker } from '../../../app/providers/TickerProvider.jsx';
import { sceneMood } from '../../../domain/policies/SceneMood.js';
import { useBriefing } from '../../briefing/hooks/useBriefing.js';
import { soundEngine } from '../../../shared/sound/soundEngine.js';
import { useTrust } from '../../trust/hooks/useTrust.js';
import { useMarketSignalSound } from '../hooks/useMarketSignalSound.js';

/** Ilyen gyakran nézi meg újra a napi összefoglalót (az esti futás eredménye így nyitott ablakban is megérkezik). */
const REFRESH_MS = 5 * 60 * 1000;

/**
 * Láthatatlan „rendező”: a kiválasztott ticker napi összefoglalójából (rezsim,
 * ingadozás a megszokotthoz képest) és a bizalmi szintből hangolja a háttér
 * hangulatát. Hiányzó adatnál a hangulat semleges marad. Új napi előrejelzésnél
 * és rezsimváltásnál (bekapcsolt hangnál) hangjelzést ad, és a háttér-ambientet
 * is ugyanerre a hangulatra hangolja.
 */
export default function MoodDirector() {
  const { scene } = useScene();
  const { ticker } = useTicker();
  const [refresh, setRefresh] = useState(0);
  const briefing = useBriefing(ticker, refresh);
  const { assessment } = useTrust(ticker);

  // Frissítés alatt az előző adat érvényes marad, így a hangulat nem villan semlegesre;
  // tickerváltáskor viszont a régi ticker adata már nem számít.
  const data = String(briefing.data?.ticker ?? '').toUpperCase() === String(ticker ?? '').toUpperCase() ? briefing.data : null;
  const regime = data?.regime?.state ?? null;
  const vsTypical = data?.volatility?.vsTypical ?? null;
  const trust = assessment?.level ?? null;
  const mood = useMemo(() => sceneMood({ regime, vsTypical, trust }), [regime, vsTypical, trust]);

  useEffect(() => {
    const id = window.setInterval(() => setRefresh((value) => value + 1), REFRESH_MS);
    return () => window.clearInterval(id);
  }, []);

  useMarketSignalSound(ticker, data);

  useEffect(() => {
    if (!scene) return;
    scene.setMood(mood);
    document.documentElement.dataset.mood = mood.tone;
  }, [scene, mood]);

  // A háttér-ambient (ha be van kapcsolva) ugyanazt a hangulatot követi, mint a kép.
  useEffect(() => {
    soundEngine.setMood(mood);
  }, [mood]);

  return null;
}
