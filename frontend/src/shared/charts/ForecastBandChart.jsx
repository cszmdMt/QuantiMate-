import { useMemo } from 'react';
import { useElementWidth } from '../hooks/useElementWidth.js';
import { bandPath, createFrame, createLinearScale, extent, linePath } from './ChartFactory.js';

const HEIGHT = 240;

/**
 * Legyezőgrafikon: az utolsó záróártól a horizontokig a 90 %-os és az
 * 50 %-os sáv, valamint a medián. Az x tengely √nap szerint skáláz — a
 * bizonytalanság nagyjából √h-val nő, így a sáv tölcsérként nyílik.
 */
export default function ForecastBandChart({ forecast }) {
  const [frameRef, width] = useElementWidth(640);

  const geometry = useMemo(() => {
    const frame = createFrame(width, HEIGHT, { top: 16, right: 64, bottom: 28, left: 18 });
    const points = [
      { day: 0, median: forecast.originPrice, band90: [forecast.originPrice, forecast.originPrice], band50: [forecast.originPrice, forecast.originPrice] },
      ...forecast.horizons.map((h) => ({ day: h.horizon, median: h.median, band90: h.band90, band50: h.band50 })),
    ];
    const x = createLinearScale([0, Math.sqrt(Math.max(...points.map((p) => p.day)))], [frame.left, frame.right]);
    const xAt = (day) => x(Math.sqrt(day));
    const y = createLinearScale(extent(points.flatMap((p) => [...p.band90, p.median]), 0.08), [frame.bottom, frame.top]);
    const at = (accessor) => points.map((p) => [xAt(p.day), y(accessor(p))]);
    const last = points.at(-1);
    return {
      frame,
      ticks: points.map((p) => ({ x: xAt(p.day), label: p.day === 0 ? 'MA' : `+${p.day}D` })),
      band90: bandPath(at((p) => p.band90[1]), at((p) => p.band90[0])),
      band50: bandPath(at((p) => p.band50[1]), at((p) => p.band50[0])),
      median: linePath(at((p) => p.median)),
      origin: [xAt(0), y(forecast.originPrice)],
      edgeLabels: [
        { y: y(last.band90[1]), text: last.band90[1].toFixed(2) },
        { y: y(last.median), text: last.median.toFixed(2) },
        { y: y(last.band90[0]), text: last.band90[0].toFixed(2) },
      ],
      lastX: xAt(last.day),
    };
  }, [forecast, width]);

  return (
    <div ref={frameRef} className="qm-fan-frame">
      <svg className="qm-fan" width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={`${forecast.ticker} előrejelzési sávok`}>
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
        {geometry.edgeLabels.map((label) => (
          <text key={label.text + label.y} x={geometry.lastX + 8} y={label.y + 3} className="qm-fan__edge">
            {label.text}
          </text>
        ))}
      </svg>
    </div>
  );
}
