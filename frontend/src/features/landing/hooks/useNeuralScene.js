import { useEffect, useState } from 'react';
import { NeuralScene } from '../../../shared/scene/NeuralScene.js';
import { CLUSTER_CATALOG } from '../../../shared/scene/clusterCatalog.js';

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
 * A jelenetet állapotként adja vissza (nem ref-ként), így a gyermek-
 * komponensek effektjei a létrejötte után újrafutnak és feliratkozhatnak.
 *
 * @returns {{ scene: NeuralScene|null, status: 'loading'|'ready'|'unsupported' }}
 */
export function useNeuralScene(containerRef) {
  const [scene, setScene] = useState(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    if (!supportsWebGL()) {
      setStatus('unsupported');
      return undefined;
    }

    let instance;
    try {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      instance = new NeuralScene(container, { catalog: CLUSTER_CATALOG, reducedMotion });
    } catch (error) {
      console.error('[QuantiMate] A 3D jelenet nem indult el:', error);
      setStatus('unsupported');
      return undefined;
    }
    setScene(instance);
    setStatus('ready');

    return () => {
      setScene(null);
      instance.dispose();
    };
  }, [containerRef]);

  return { scene, status };
}
