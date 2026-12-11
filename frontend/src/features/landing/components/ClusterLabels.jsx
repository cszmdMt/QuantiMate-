import { useRef, useState } from 'react';
import { CLUSTER_CATALOG } from '../../../shared/scene/clusterCatalog.js';
import { useSceneEvent } from '../../../shared/hooks/useSceneEvent.js';

/**
 * A fürtök 3D-ben követett, lebegő üvegcímkéi. A pozíciót minden képkockán
 * közvetlenül a DOM-ba írjuk (React-újrarenderelés nélkül), így 60 FPS
 * mellett sem terheli a felületet.
 */
export default function ClusterLabels({ scene }) {
  const labelRefs = useRef([]);
  const [hovered, setHovered] = useState(null);

  useSceneEvent(scene, 'frame', ({ labels }) => {
    labels.forEach((label, index) => {
      const element = labelRefs.current[index];
      if (!element) return;
      if (!label.visible) {
        element.style.opacity = '0';
        element.style.pointerEvents = 'none';
        return;
      }
      element.style.opacity = label.opacity.toFixed(3);
      element.style.pointerEvents = label.opacity > 0.4 ? 'auto' : 'none';
      element.style.transform = `translate3d(${label.x.toFixed(1)}px, ${label.y.toFixed(1)}px, 0) translate(-50%, -135%) scale(${label.scale.toFixed(3)})`;
    });
  });
  useSceneEvent(scene, 'hover', ({ index }) => setHovered(index));

  return (
    <div className="qm-labels">
      {CLUSTER_CATALOG.map((cluster, index) => (
        <button
          key={cluster.id}
          type="button"
          ref={(element) => {
            labelRefs.current[index] = element;
          }}
          className={`qm-label${hovered === index ? ' is-active' : ''}`}
          style={{ '--accent': cluster.colors[0] }}
          onMouseEnter={() => scene?.setHoveredCluster(index)}
          onMouseLeave={() => scene?.setHoveredCluster(null)}
          onFocus={() => scene?.setHoveredCluster(index)}
          onBlur={() => scene?.setHoveredCluster(null)}
          onClick={() => scene?.focusCluster(index)}
        >
          <span className="qm-label__name">{cluster.name}</span>
          <span className="qm-label__subtitle">{cluster.subtitle}</span>
        </button>
      ))}
    </div>
  );
}
