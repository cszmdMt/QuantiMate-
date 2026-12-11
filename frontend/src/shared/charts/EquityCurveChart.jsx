import { useMemo } from 'react';
import { createFrame, createLinearScale, extent, linePath } from './ChartFactory.js';

const WIDTH = 640;
const HEIGHT = 220;

/** Tőkegörbe (és opcionálisan a benchmark) a kezdeti tőkéhez normálva. */
export default function EquityCurveChart({ equity, benchmark, color = '#fb923c' }) {
  const geometry = useMemo(() => {
    const frame = createFrame(WIDTH, HEIGHT, { top: 12, right: 12, bottom: 24, left: 12 });
    const series = [equity, benchmark].filter((s) => s && s.length > 1);
    const length = Math.max(...series.map((s) => s.length));
    const x = createLinearScale([0, length - 1], [frame.left, frame.right]);
    const y = createLinearScale(extent(series.flatMap((s) => s.map((p) => p.value)), 0.05), [frame.bottom, frame.top]);
    const path = (s) => (s && s.length > 1 ? linePath(s.map((p, i) => [x(i), y(p.value)])) : '');
    return {
      frame,
      equity: path(equity),
      benchmark: path(benchmark),
      baseline: y(equity[0]?.value ?? 1),
      labels: [equity[0]?.date, equity.at(-1)?.date],
    };
  }, [equity, benchmark]);

  return (
    <svg className="qm-equity" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Tőkegörbe">
      <line x1={geometry.frame.left} x2={geometry.frame.right} y1={geometry.baseline} y2={geometry.baseline} className="qm-equity__baseline" />
      {geometry.benchmark && <path d={geometry.benchmark} className="qm-equity__benchmark" />}
      <path d={geometry.equity} className="qm-equity__line" stroke={color} />
      <text x={geometry.frame.left} y={HEIGHT - 6} className="qm-equity__label">
        {geometry.labels[0]}
      </text>
      <text x={geometry.frame.right} y={HEIGHT - 6} className="qm-equity__label" textAnchor="end">
        {geometry.labels[1]}
      </text>
    </svg>
  );
}
