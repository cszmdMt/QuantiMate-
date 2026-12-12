import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useScene } from '../../app/providers/SceneProvider.jsx';
import { HudBootController } from '../effects/HudBootController.js';
import { clusterForPath } from '../scene/routeClusters.js';
import '../effects/HudBoot.css';
import './RouteStage.css';

/**
 * Az oldal „kibomlása” a 3D fürt fényéből: útvonalváltáskor a tartalom a
 * fürt képernyőhelyéről nyílik ki (kör alakú feltárás + élesedés), miközben a
 * kamera ugyanoda repül be. Útvonalanként újracsatol, így minden váltás újra lejátszódik.
 */
export default function RouteStage({ children }) {
  const { pathname } = useLocation();
  return (
    <RouteEmergence key={pathname} pathname={pathname}>
      {children}
    </RouteEmergence>
  );
}

function RouteEmergence({ pathname, children }) {
  const { scene } = useScene();
  const ref = useRef(null);

  // Festés előtt: a fürt képernyőhelyét az elem saját koordinátáira váltjuk.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const origin = scene?.projectClusterById(clusterForPath(pathname));
    const x = origin?.visible ? origin.x - rect.left : rect.width / 2;
    const y = origin?.visible ? Math.max(0, origin.y - rect.top) : Math.min(rect.height, window.innerHeight) / 3;
    element.style.setProperty('--qm-origin-x', `${Math.round(x)}px`);
    element.style.setProperty('--qm-origin-y', `${Math.round(y)}px`);
    element.dataset.emerge = 'on';
    // A scene szándékosan nem függőség: csak a csatolás pillanatának helyzete számít.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A lap paneljei lépcsőzetesen „bootolnak” — a később (adattal) megjelenők is.
  useEffect(() => {
    const controller = new HudBootController(ref.current).start();
    return () => controller.stop();
  }, []);

  return (
    <div ref={ref} className="qm-route" onAnimationEnd={(event) => {
      if (event.target === ref.current) ref.current.dataset.emerge = 'done';
    }}>
      {children}
    </div>
  );
}
