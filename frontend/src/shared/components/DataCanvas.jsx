import { useEffect, useRef, useState } from 'react';
import { useQuality } from '../../app/providers/QualityProvider.jsx';
import { useScene } from '../../app/providers/SceneProvider.jsx';
import { DataStage } from '../scene/stage/DataStage.js';
import './DataCanvas.css';

function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Egy lap 3D adatnézetének React-kerete: létrehozza a `DataStage`-et, beleteszi
 * a `createVisual()` által adott nézetet az adattal, és amíg látszik, lassabb
 * tempóra fogja a közös 3D hátteret. Adat nélkül (`data == null`) a nézet
 * „alvó” formában jelenik meg, a `dormantText` felirattal — kitalált számok nélkül.
 *
 * @param {{
 *   createVisual: () => import('../scene/stage/DataVisual.js').DataVisual,
 *   data: any,
 *   title: string,
 *   caption?: string,
 *   dormantText?: string,
 *   height?: number,
 *   children?: React.ReactNode,
 * }} props
 */
export default function DataCanvas({ createVisual, data, title, caption, dormantText = 'NINCS ADAT', height = 340, children }) {
  const { profile, reducedMotion } = useQuality();
  const { scene } = useScene();
  const hostRef = useRef(null);
  const stageRef = useRef(null);
  const [hover, setHover] = useState(null);
  const [failed, setFailed] = useState(false);
  const enabled = profile.dataStages && !failed;

  // A színpad életciklusa: minőségváltáskor (képpont-sűrűség) újraépül.
  useEffect(() => {
    if (!enabled || !hostRef.current) return undefined;
    if (!supportsWebGL()) {
      setFailed(true);
      return undefined;
    }
    let stage;
    try {
      stage = new DataStage(hostRef.current, { pixelRatio: profile.dataStagePixelRatio, reducedMotion });
    } catch (error) {
      console.error('[QuantiMate] Az adatnézet nem indult el:', error);
      setFailed(true);
      return undefined;
    }
    stageRef.current = stage;
    const stopHover = stage.on('hover', (state) => setHover(state.label ? state : null));
    const release = scene?.holdThrottle() ?? (() => {});
    return () => {
      release();
      stopHover();
      stage.dispose();
      stageRef.current = null;
    };
  }, [enabled, profile.dataStagePixelRatio, reducedMotion, scene]);

  // Új adat vagy új nézet: a színpad újraépíti a jelenetet.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.setVisual(createVisual().mount(data ?? null, { reducedMotion }));
  }, [createVisual, data, reducedMotion, enabled, profile.dataStagePixelRatio]);

  const dormant = data == null;
  return (
    <section className="qm-data-stage" data-dormant={dormant} aria-label={title}>
      <header className="qm-data-stage__header">
        <h2>{title}</h2>
        {caption && <p>{caption}</p>}
      </header>
      <div className="qm-data-stage__viewport" style={{ height }}>
        {enabled ? <div ref={hostRef} className="qm-data-stage__canvas" /> : <div className="qm-data-stage__fallback">A 3D nézet ezen a gépen ki van kapcsolva.</div>}
        {dormant && (
          <div className="qm-data-stage__dormant" role="status">
            <i aria-hidden="true" />
            {dormantText}
          </div>
        )}
        {hover && (
          <div className="qm-data-stage__tooltip" style={{ left: hover.x, top: hover.y }} role="tooltip">
            {hover.label}
          </div>
        )}
        {enabled && !dormant && <span className="qm-data-stage__hint">húzd a forgatáshoz · görgess a nagyításhoz</span>}
      </div>
      {children}
    </section>
  );
}
