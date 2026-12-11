import { useRef } from 'react';
import { useSceneEvent } from '../../../shared/hooks/useSceneEvent.js';

/**
 * A nagy „Kezdés” gomb: a központi magot körülölelő üveggyűrű, amely
 * képkockánként követi a mag képernyőpozícióját.
 */
export default function StartButton({ scene, hidden, onStart }) {
  const ref = useRef(null);

  useSceneEvent(scene, 'frame', ({ core }) => {
    const element = ref.current;
    if (!element) return;
    element.style.transform = `translate3d(${core.x.toFixed(1)}px, ${core.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
  });

  return (
    <button
      ref={ref}
      type="button"
      className={`qm-start${hidden ? ' is-hidden' : ''}`}
      onClick={onStart}
      onMouseEnter={() => scene?.setCoreAttention(true)}
      onMouseLeave={() => scene?.setCoreAttention(false)}
      onFocus={() => scene?.setCoreAttention(true)}
      onBlur={() => scene?.setCoreAttention(false)}
      tabIndex={hidden ? -1 : 0}
      aria-hidden={hidden}
    >
      <span className="qm-start__ring" aria-hidden="true" />
      <span className="qm-start__ring qm-start__ring--inner" aria-hidden="true" />
      <span className="qm-start__label">
        KEZDÉS
        <span className="qm-start__arrow" aria-hidden="true">→</span>
      </span>
    </button>
  );
}
