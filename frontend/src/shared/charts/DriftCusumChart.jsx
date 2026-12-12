import { useMemo } from 'react';
import { createFrame, createLinearScale, extent, linePath } from './ChartFactory.js';

const WIDTH = 640;
const HEIGHT = 180;

/** CUSUM-statisztika a riasztási küszöbbel és az első riasztás jelölésével. */
export default function DriftCusumChart({ cusum, threshold, alarmAt }) {
  const geometry = useMemo(() => {
    const frame = createFrame(WIDTH, HEIGHT, { top: 12, right: 12, bottom: 14, left: 12 });
    const x = createLinearScale([0, Math.max(1, cusum.length - 1)], [frame.left, frame.right]);
    const values = Number.isFinite(threshold) ? [...cusum, threshold, 0] : [...cusum, 0];
    const y = createLinearScale(extent(values, 0.08), [frame.bottom, frame.top]);
    return {
      frame,
      line: linePath(cusum.map((value, index) => [x(index), y(value)])),
      thresholdY: Number.isFinite(threshold) ? y(threshold) : null,
      alarmX: alarmAt !== null && alarmAt !== undefined ? x(alarmAt) : null,
    };
  }, [cusum, threshold, alarmAt]);

  return (
    <svg className="qm-cusum" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label="CUSUM drift-statisztika">
      {geometry.thresholdY !== null && (
        <line x1={geometry.frame.left} x2={geometry.frame.right} y1={geometry.thresholdY} y2={geometry.thresholdY} className="qm-cusum__threshold" />
      )}
      {geometry.alarmX !== null && (
        <line x1={geometry.alarmX} x2={geometry.alarmX} y1={geometry.frame.top} y2={geometry.frame.bottom} className="qm-cusum__alarm" />
      )}
      <path d={geometry.line} className="qm-cusum__line" />
    </svg>
  );
}
