import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useScene } from '../../../app/providers/SceneProvider.jsx';
import { FrameLoop } from '../../../core/motion/FrameLoop.js';
import DecodeText from '../../../shared/components/DecodeText.jsx';
import { CameraScript } from '../../../shared/scene/CameraScript.js';
import { playSound } from '../../../shared/sound/soundEngine.js';
import { briefingShots } from '../cinema/briefingShots.js';
import './BriefingCinema.css';

const HOME_CLUSTER = 'regimes';
const TRAVEL_SECONDS = 1.6;

/**
 * „Napi mozi”: a napi összefoglaló filmszerű bemutatása. A kamera a háttér
 * fürtjei között repül, a mondatok feliratként jelennek meg (ugyanaz a szöveg,
 * mint az oldalon). Esc vagy a „Kihagyás” bármikor leállítja.
 * @param {{ briefing: import('../../../domain/models/MarketBriefing.js').MarketBriefing }} props
 */
export default function BriefingCinema({ briefing }) {
  const { scene } = useScene();
  const [playing, setPlaying] = useState(false);
  const [caption, setCaption] = useState(null);
  const [progress, setProgress] = useState(0);
  const stopRef = useRef(null);

  const stop = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
    setPlaying(false);
    setCaption(null);
    setProgress(0);
    document.documentElement.removeAttribute('data-cinema');
    scene?.travelTo(HOME_CLUSTER, { duration: 1.4 });
  }, [scene]);

  const play = useCallback(() => {
    if (!scene) return;
    const script = new CameraScript(briefingShots(briefing), { travelSeconds: TRAVEL_SECONDS });
    const total = script.shots.length;
    const timeline = script.compile({
      travelTo: (id) => scene.travelTo(id, { duration: TRAVEL_SECONDS }),
      caption: (shot, index) => {
        playSound('tick');
        setCaption({ ...shot, index, total });
      },
      end: () => window.setTimeout(stop, 0),
    });
    const unsubscribe = FrameLoop.shared.add((dt) => {
      timeline.advance(dt);
      setProgress(Math.min(1, timeline.time / script.duration));
      return !timeline.finished;
    });
    stopRef.current = unsubscribe;
    document.documentElement.setAttribute('data-cinema', 'on');
    setPlaying(true);
  }, [briefing, scene, stop]);

  useEffect(() => {
    if (!playing) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') stop();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playing, stop]);

  // Oldalelhagyáskor a mozi leáll, a kamera nem marad félúton.
  useEffect(
    () => () => {
      stopRef.current?.();
      document.documentElement.removeAttribute('data-cinema');
    },
    [],
  );

  return (
    <>
      <button type="button" className="qm-cinema-play qm-magnetic" onClick={play} disabled={!scene || playing}>
        <span aria-hidden="true">▶</span> Napi mozi
      </button>
      {playing &&
        createPortal(
          <div className="qm-cinema" role="dialog" aria-modal="true" aria-label={`Napi összefoglaló · ${briefing.ticker}`}>
            <div className="qm-cinema__bar qm-cinema__bar--top">
              <span>
                {briefing.ticker} · {briefing.asOf}
              </span>
              <button type="button" onClick={stop} autoFocus>
                Kihagyás <kbd>Esc</kbd>
              </button>
            </div>
            <div className="qm-cinema__bar qm-cinema__bar--bottom">
              {caption && (
                <p key={caption.index} className="qm-cinema__caption" data-tone={caption.tone} data-topic={caption.topic} aria-live="polite">
                  <span className="qm-cinema__count">
                    {String(caption.index + 1).padStart(2, '0')} / {String(caption.total).padStart(2, '0')}
                  </span>
                  <DecodeText value={caption.caption} delay={0} duration={Math.min(1.6, 0.4 + caption.caption.length * 0.008)} />
                </p>
              )}
              <i className="qm-cinema__progress" style={{ '--progress': progress }} aria-hidden="true" />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
