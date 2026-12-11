import { useMemo, useState } from 'react';
import { formatLoss } from '../../../domain/policies/Formatters.js';

const WIDTH = 320;
const HEIGHT = 120;
const PAD = { top: 8, right: 6, bottom: 8, left: 6 };

export const SERIES_COLORS = Object.freeze({ V8: '#fb923c', 'V8.5': '#38bdf8', reference: '#64748b' });

function seriesColor(version) {
  return SERIES_COLORS[version] ?? '#c084fc';
}

/**
 * Dátumpáronkénti veszteség verziónként és a referencia (szaggatott).
 * Rámutatva a legközelebbi dátumpár értékei olvashatók le.
 */
export default function PairLossChart({ band, versions }) {
  const [hoverIndex, setHoverIndex] = useState(null);
  const pairs = band.pairs;

  const geometry = useMemo(() => {
    const values = pairs.flatMap((pair) => [pair.referenceLoss, ...versions.map((v) => pair.losses[v])]).filter(Number.isFinite);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const x = (index) => PAD.left + (index / Math.max(1, pairs.length - 1)) * (WIDTH - PAD.left - PAD.right);
    const y = (value) => PAD.top + (1 - (value - min) / span) * (HEIGHT - PAD.top - PAD.bottom);
    const line = (pick) =>
      pairs
        .map((pair, index) => [index, pick(pair)])
        .filter(([, value]) => Number.isFinite(value))
        .map(([index, value]) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`)
        .join(' ');
    return {
      x,
      reference: line((pair) => pair.referenceLoss),
      lines: versions.map((version) => ({ version, points: line((pair) => pair.losses[version]) })),
    };
  }, [pairs, versions]);

  const active = hoverIndex ?? pairs.length - 1;
  const activePair = pairs[active];

  const handleMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    setHoverIndex(Math.round(Math.min(1, Math.max(0, ratio)) * (pairs.length - 1)));
  };

  return (
    <figure className="qm-chart">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${band.title} veszteség dátumpáronként`}
        onMouseMove={handleMove}
        onMouseLeave={() => setHoverIndex(null)}
      >
        <polyline className="qm-chart__reference" points={geometry.reference} stroke={SERIES_COLORS.reference} />
        {/* A korábbi verzió vastagabban, alul fut, hogy az átfedő vonalak mindkettője látsszon. */}
        {geometry.lines.map(({ version, points }, index) => (
          <polyline
            key={version}
            className="qm-chart__line"
            points={points}
            stroke={seriesColor(version)}
            strokeWidth={index === 0 && geometry.lines.length > 1 ? 3.2 : 1.4}
            strokeOpacity={index === 0 && geometry.lines.length > 1 ? 0.55 : 1}
          />
        ))}
        {activePair && (
          <line className="qm-chart__cursor" x1={geometry.x(active)} x2={geometry.x(active)} y1={0} y2={HEIGHT} />
        )}
      </svg>
      {activePair && (
        <figcaption className="qm-chart__readout">
          <span className="qm-chart__date">
            #{activePair.pairId} · {activePair.forecastDate}
          </span>
          {versions.map((version) => (
            <span key={version} style={{ color: seriesColor(version) }}>
              {version} {formatLoss(activePair.losses[version], band.lossMetric)}
            </span>
          ))}
          <span style={{ color: SERIES_COLORS.reference }}>REF {formatLoss(activePair.referenceLoss, band.lossMetric)}</span>
        </figcaption>
      )}
    </figure>
  );
}
