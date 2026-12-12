import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { NeuralScene } from '../../shared/scene/NeuralScene.js';
import { CLUSTER_CATALOG } from '../../shared/scene/clusterCatalog.js';
import { useQuality } from './QualityProvider.jsx';

const SceneContext = createContext({ scene: null, status: 'loading' });

function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Az egész alkalmazás közös, állandó 3D háttere. A jelenet egyszer jön
 * létre, és az útvonalváltások között is életben marad (nem indul újra),
 * így a kezdőoldal és a belső oldalak egyetlen folytonos térben vannak.
 */
export function SceneProvider({ mode, children }) {
  const stageRef = useRef(null);
  const [state, setState] = useState({ scene: null, status: 'loading' });
  const { settings, profile } = useQuality();

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return undefined;
    if (!supportsWebGL()) {
      setState({ scene: null, status: 'unsupported' });
      return undefined;
    }
    let instance;
    try {
      instance = new NeuralScene(container, { catalog: CLUSTER_CATALOG, reducedMotion: settings.reducedMotion });
      instance.applyQuality(settings.profile);
    } catch (error) {
      console.error('[QuantiMate] A 3D jelenet nem indult el:', error);
      setState({ scene: null, status: 'unsupported' });
      return undefined;
    }
    // Tartós akadozásnál automatikus módban a minőségi szint lép vissza.
    const stopSlow = instance.on('slow', (handled) => {
      handled.downgraded = settings.reportSustainedSlowness();
    });
    setState({ scene: instance, status: 'ready' });
    return () => {
      stopSlow();
      setState({ scene: null, status: 'loading' });
      instance.dispose();
    };
  }, [settings]);

  useEffect(() => {
    state.scene?.applyQuality(profile);
  }, [state.scene, profile]);

  return (
    <SceneContext.Provider value={state}>
      <div className="qm-stage" data-mode={mode} data-status={state.status} aria-hidden="true">
        <div ref={stageRef} className="qm-stage__canvas" />
        <div className="qm-stage__vignette" />
        <div className="qm-stage__scrim" />
      </div>
      {children}
    </SceneContext.Provider>
  );
}

/** @returns {{ scene: NeuralScene|null, status: 'loading'|'ready'|'unsupported' }} */
export function useScene() {
  return useContext(SceneContext);
}

const DORMANT = 0.22;

/**
 * Egy oldal jelzi a saját fürtjének, hogy van-e mögötte valós adat:
 * sikeres betöltésnél a fürt felragyog, hibánál / adat nélkül szunnyad.
 */
export function useClusterSignal(clusterId, status) {
  const { scene } = useScene();
  useEffect(() => {
    if (!scene || status === 'loading') return;
    scene.setClusterActivity(clusterId, status === 'success' ? 1 : DORMANT);
  }, [scene, clusterId, status]);
}

export const AMBIENT_DORMANT_LEVEL = DORMANT;
