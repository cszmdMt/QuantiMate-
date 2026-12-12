import { useLayoutEffect, useRef } from 'react';
import { useQuality } from '../../app/providers/QualityProvider.jsx';
import { FrameLoop } from '../../core/motion/FrameLoop.js';
import { scrambleFrame } from '../../core/motion/TextScrambler.js';
import './DecodeText.css';

function seedFor(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(hash);
}

/**
 * Dekódolódó érték: betűzajból áll össze balról jobbra, amikor megjelenik vagy
 * megváltozik. A képernyőolvasó végig a végleges értéket kapja (rejtett szöveg),
 * a zajos képkockák csak a látványban vannak. Csökkentett mozgásnál azonnal kész.
 *
 * @param {{ value: string|number, duration?: number, delay?: number, className?: string, as?: string }} props
 *   `delay`, `duration` másodpercben; az alapkésleltetés a HUD-boot tartalmi fázisához igazodik
 */
export default function DecodeText({ value, duration = 0.85, delay = 0.35, className = '', as: Tag = 'span' }) {
  const { reducedMotion } = useQuality();
  const textRef = useRef(null);
  const text = String(value ?? '');

  useLayoutEffect(() => {
    const node = textRef.current;
    if (!node) return undefined;
    if (reducedMotion || text.length === 0) {
      node.textContent = text;
      return undefined;
    }
    const seed = seedFor(text);
    let elapsed = 0;
    node.textContent = scrambleFrame(text, 0, { seed });
    return FrameLoop.shared.add((dt) => {
      elapsed += dt;
      const progress = (elapsed - delay) / duration;
      node.textContent = scrambleFrame(text, Math.max(0, progress), { seed });
      return progress < 1;
    });
  }, [text, duration, delay, reducedMotion]);

  return (
    <Tag className={`qm-decode ${className}`.trim()}>
      <span className="qm-decode__sr">{text}</span>
      <span ref={textRef} aria-hidden="true" />
    </Tag>
  );
}
