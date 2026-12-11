import { useEffect, useMemo, useRef } from 'react';
import { useScene } from '../../../app/providers/SceneProvider.jsx';
import { FOREST_VERSION_COLORS } from '../../../shared/scene/BoostingForest.js';
import { useSceneEvent } from '../../../shared/hooks/useSceneEvent.js';
import './BoostingForestHero.css';

const VIEW_SHIFT = 0.13;

function treesText(count) {
  return count === 0 ? 'naive' : `${count.toLocaleString('en-US')} trees`;
}

/**
 * Átlátszó sáv a dashboard tetején: mögötte a 3D háttérben kinő a
 * boosting-erdő. Sávonként két fa (V8, V8.5) a választott LightGBM-fák
 * valós medián számával; az ágak alakja stilizált.
 */
export default function BoostingForestHero({ selection }) {
  const { scene } = useScene();
  const heroRef = useRef(null);
  const labelRefs = useRef(new Map());

  const groves = useMemo(
    () =>
      selection.bands.flatMap((band) =>
        band.versions.map((v) => ({ key: band.key, label: band.title, version: v.version, trees: v.medianTrees })),
      ),
    [selection],
  );

  useEffect(() => {
    if (!scene) return undefined;
    scene.setForest({ clusterId: 'experiments', groves });
    scene.setViewShift(VIEW_SHIFT);
    return () => {
      scene.setForest(null);
      scene.setViewShift(0);
    };
  }, [scene, groves]);

  useSceneEvent(scene, 'frame', ({ forest }) => {
    const hero = heroRef.current?.getBoundingClientRect();
    for (const anchor of forest) {
      const element = labelRefs.current.get(anchor.key);
      if (!element) continue;
      const inside = hero && anchor.visible && anchor.y > hero.top + 6 && anchor.y < hero.bottom - 10;
      element.style.opacity = inside ? '1' : '0';
      element.style.transform = `translate3d(${anchor.x.toFixed(1)}px, ${anchor.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  });

  return (
    <section ref={heroRef} className="qm-forest-hero" aria-label="Boosting-erdő">
      <div className="qm-forest-hero__text">
        <h2 className="qm-forest-hero__title">BOOSTING FOREST</h2>
        <p className="qm-forest-hero__caption">
          Sávonként a választott LightGBM-fák medián száma. A fa mérete valós, az ágak alakja stilizált; a fa nélküli
          naiv választás izzó mag.
        </p>
        <div className="qm-forest-hero__legend">
          {selection.versions.map((version) => (
            <span key={version}>
              <i style={{ background: FOREST_VERSION_COLORS[version] }} /> {version}
            </span>
          ))}
        </div>
      </div>
      <div className="qm-forest-hero__labels" aria-hidden="true">
        {selection.bands.map((band) => (
          <div
            key={band.key}
            ref={(element) => {
              if (element) labelRefs.current.set(band.key, element);
              else labelRefs.current.delete(band.key);
            }}
            className="qm-forest-label"
          >
            <span className="qm-forest-label__band">{band.title}</span>
            <span className="qm-forest-label__trees">
              {band.versions.map((v) => (
                <span key={v.version} style={{ color: FOREST_VERSION_COLORS[v.version] }}>
                  {treesText(v.medianTrees)}
                </span>
              ))}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
