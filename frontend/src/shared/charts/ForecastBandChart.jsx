import { useMemo } from 'react';
import { bandPath, createFrame, createLinearScale, extent, linePath } from './ChartFactory.js';

const WIDTH = 640;
const HEIGHT = 220;

/**
 * Legyezőgrafikon: az utolsó záróártól a horizontokig a 90 %-os és az
 * 50 %-os sáv, valamint a medián. Az x tengely kereskedési napokban mér.
 */
export default function ForecastBandChart({ forecast }) {
  const geometry = useMemo(() => {
    const frame = createFrame(WIDTH, HEIGHT, { top: 14, right: 40, bottom: 26, left: 14 });
    const points = [
      { day: 0, median: forecast.originPrice, band90: [forecast.originPrice, forecast.originPrice], band50: [forecast.originPrice, forecast.originPrice] },
      ...forecast.horizons.map((h) => ({ day: h.horizon, median: h.median, band90: h.band90, band50: h.band50 })),
    ];
    const x = createLinearScale([0, Math.max(...points.map((p) => p.day))], [frame.left, frame.right]);
    const y = createLinearScale(extent(points.flatMap((p) => [...p.band90, p.median]), 0.08), [frame.bottom, frame.top]);
    const at = (accessor) => points.map((p) => [x(p.day), y(accessor(p))]);
    return {
      frame,
      ticks: points.map((p) => ({ x: x(p.day), label: p.day === 0 ? 'NOW' : `+${p.day}D` })),
      band90: bandPath(at((p) => p.band90[1]), at((p) => p.band90[0])),
      band50: bandPath(at((p) => p.band50[1]), at((p) => p.band50[0])),
      median: linePath(at((p) => p.median)),
      origin: [x(0), y(forecast.originPrice)],
    };
  }, [forecast]);

  return (
    <svg className="qm-fan" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${forecast.ticker} előrejelzési sávok`}>
      {geometry.ticks.map((tick) => (
        <g key={tick.label}>
          <line x1={tick.x} x2={tick.x} y1={geometry.frame.top} y2={geometry.frame.bottom} className="qm-fan__grid" />
          <text x={tick.x} y={HEIGHT - 8} className="qm-fan__tick">
            {tick.label}
          </text>
        </g>
      ))}
      <path d={geometry.band90} className="qm-fan__band90" />
      <path d={geometry.band50} className="qm-fan__band50" />
      <path d={geometry.median} className="qm-fan__median" />
      <circle cx={geometry.origin[0]} cy={geometry.origin[1]} r={4} className="qm-fan__origin" />
    </svg>
  );
}
