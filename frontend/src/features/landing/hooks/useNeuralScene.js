import { useEffect, useRef, useState } from 'react';
import { NeuralScene } from '../scene/NeuralScene.js';
import { CLUSTER_CATALOG } from '../scene/clusterCatalog.js';

function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Létrehozza a 3D jelenetet a megadott konténerben, és leszereléskor
 * felszabadítja (a StrictMode kettős csatolását is kezeli).
 *
 * @returns {{ sceneRef: React.MutableRefObject<NeuralScene|null>, status: 'loading'|'ready'|'unsupported' }}
 */
export function useNeuralScene(containerRef) {
  const sceneRef = useRef(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    if (!supportsWebGL()) {
      setStatus('unsupported');
      return undefined;
    }

    let scene;
    try {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      scene = new NeuralScene(container, { catalog: CLUSTER_CATALOG, reducedMotion });
    } catch (error) {
      console.error('[QuantiMate] A 3D jelenet nem indult el:', error);
      setStatus('unsupported');
      return undefined;
    }
    sceneRef.current = scene;
    setStatus('ready');

    return () => {
      sceneRef.current = null;
      scene.dispose();
    };
  }, [containerRef]);

  return { sceneRef, status };
}
