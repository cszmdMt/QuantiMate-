import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AMBIENT_DORMANT_LEVEL, SceneProvider, useScene } from '../../app/providers/SceneProvider.jsx';
import { ROUTES } from '../../app/routes.js';
import { CLUSTER_CATALOG } from '../scene/clusterCatalog.js';
import './RootLayout.css';

/** Útvonalanként a háttér módja és a hozzá tartozó fürt. */
const ROUTE_CLUSTERS = Object.freeze({
  [ROUTES.briefing]: 'regimes',
  [ROUTES.dashboard]: 'experiments',
  [ROUTES.forecast]: 'forecast',
  [ROUTES.backtest]: 'backtest',
  [ROUTES.ledger]: 'ledger',
  [ROUTES.tools]: 'backtest',
  [ROUTES.journal]: 'data',
  [ROUTES.alerts]: 'ledger',
});

function SceneDirector() {
  const { scene } = useScene();
  const { pathname } = useLocation();
  const clusterId = ROUTE_CLUSTERS[pathname] ?? null;
  const mode = clusterId ? 'ambient' : 'landing';

  // Mód váltás: a kezdőoldalon minden fürt teljes fényű és a nézet áttekintő;
  // a belső oldalakon alapból szunnyadnak, amíg egy oldal valós adatot nem jelez.
  useEffect(() => {
    if (!scene) return;
    scene.setMode(mode);
    for (const cluster of CLUSTER_CATALOG) {
      scene.setClusterActivity(cluster.id, mode === 'landing' ? 1 : AMBIENT_DORMANT_LEVEL);
    }
    if (mode === 'landing' && scene.focusedIndex !== null) scene.resetView();
  }, [scene, mode]);

  useEffect(() => {
    if (scene && clusterId) scene.focusClusterById(clusterId);
  }, [scene, clusterId]);

  return null;
}

/** Gyökér-elrendezés: az állandó 3D háttér és fölötte az aktuális oldal. */
export default function RootLayout() {
  const { pathname } = useLocation();
  const mode = ROUTE_CLUSTERS[pathname] ? 'ambient' : 'landing';
  return (
    <SceneProvider mode={mode}>
      <SceneDirector />
      <div className="qm-root__page">
        <Outlet />
      </div>
    </SceneProvider>
  );
}
