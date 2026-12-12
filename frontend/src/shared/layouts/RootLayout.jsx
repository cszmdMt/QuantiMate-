import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AMBIENT_DORMANT_LEVEL, SceneProvider, useScene } from '../../app/providers/SceneProvider.jsx';
import { useTicker } from '../../app/providers/TickerProvider.jsx';
import GlassFilters from '../effects/GlassFilters.jsx';
import '../effects/GlassSurfaces.css';
import { CLUSTER_CATALOG } from '../scene/clusterCatalog.js';
import { clusterForPath } from '../scene/routeClusters.js';
import { playSound } from '../sound/soundEngine.js';
import './RootLayout.css';

function SceneDirector() {
  const { scene } = useScene();
  const { pathname } = useLocation();
  const clusterId = clusterForPath(pathname);
  const mode = clusterId ? 'ambient' : 'landing';
  const { theme } = useTicker();

  // Tickerváltás = jelenetváltás: új csillagkép, a fürtök szétszóródnak és összeállnak.
  useEffect(() => {
    scene?.setTheme(theme);
  }, [scene, theme]);

  // Mód váltás: a kezdőoldalon minden fürt teljes fényű és a nézet áttekintő;
  // a belső oldalakon alapból szunnyadnak, amíg egy oldal valós adatot nem jelez.
  useEffect(() => {
    if (!scene) return;
    scene.setMode(mode);
    for (const cluster of CLUSTER_CATALOG) {
      scene.setClusterActivity(cluster.id, mode === 'landing' ? 1 : AMBIENT_DORMANT_LEVEL);
    }
    // Vissza a kezdőoldalra: a kamera kihátrál, és újra az egész „agy” látszik.
    if (mode === 'landing' && scene.focusedIndex !== null) {
      scene.pullOut();
      playSound('navigate');
    }
  }, [scene, mode]);

  // Oldalváltáskor a kamera warp-ugrással berepül az oldal fürtjébe.
  useEffect(() => {
    if (scene && clusterId) {
      scene.travelTo(clusterId);
      playSound('warp');
    }
  }, [scene, clusterId]);

  return null;
}

/** Gyökér-elrendezés: az állandó 3D háttér és fölötte az aktuális oldal. */
export default function RootLayout() {
  const { pathname } = useLocation();
  const mode = clusterForPath(pathname) ? 'ambient' : 'landing';
  return (
    <SceneProvider mode={mode}>
      <SceneDirector />
      <GlassFilters />
      <div className="qm-root__page">
        <Outlet />
      </div>
    </SceneProvider>
  );
}
