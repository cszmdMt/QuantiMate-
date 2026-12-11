import { createLinearScale } from '../../../shared/charts/ChartFactory.js';
import { formatPrice } from '../../../domain/policies/Formatters.js';

const HEIGHT = 260;
const WIDTH = 300;
const PROFILE_COLORS = { tight: '#fb7185', balanced: '#fbbf24', wide: '#4ade80' };

/** Függőleges árlétra: jelenlegi ár, javasolt stop- és célszintek, saját szint. */
export default function PriceLadder({ price, suggestions, customStop, selectedStop }) {
  const levels = [price, ...suggestions.flatMap((s) => [s.stop, s.target]), customStop].filter((v) => v > 0);
  const min = Math.min(...levels);
  const max = Math.max(...levels);
  const pad = (max - min) * 0.08 || price * 0.02;
  const y = createLinearScale([min - pad, max + pad], [HEIGHT - 12, 12]);

  return (
    <svg className="qm-ladder" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Árszintek">
      <line x1={70} x2={70} y1={8} y2={HEIGHT - 8} className="qm-ladder__axis" />
      {suggestions.map((s, index) => {
        const x = 90 + index * 22;
        const color = PROFILE_COLORS[s.id];
        return (
          <g key={s.id}>
            <rect x={x} y={y(s.target)} width={12} height={y(s.stop) - y(s.target)} rx={6} fill={color} opacity={0.16} />
            <line x1={x} x2={x + 12} y1={y(s.stop)} y2={y(s.stop)} stroke={color} strokeWidth={selectedStop === s.stop ? 3 : 1.5} />
            <line x1={x} x2={x + 12} y1={y(s.target)} y2={y(s.target)} stroke={color} strokeWidth={1.5} strokeDasharray="3 2" />
          </g>
        );
      })}
      <line x1={64} x2={WIDTH - 8} y1={y(price)} y2={y(price)} className="qm-ladder__price" />
      <text x={60} y={y(price) + 4} className="qm-ladder__label" textAnchor="end">
        {formatPrice(price, '')}
      </text>
      <text x={WIDTH - 8} y={y(price) - 6} className="qm-ladder__tag" textAnchor="end">
        belépő
      </text>
      {customStop > 0 && (
        <g>
          <line x1={64} x2={WIDTH - 8} y1={y(customStop)} y2={y(customStop)} className="qm-ladder__custom" />
          <text x={WIDTH - 8} y={y(customStop) - 6} className="qm-ladder__tag qm-ladder__tag--custom" textAnchor="end">
            saját stop
          </text>
        </g>
      )}
      {suggestions.map((s) => (
        <text key={`l-${s.id}`} x={60} y={y(s.stop) + 4} className="qm-ladder__label" textAnchor="end" fill={PROFILE_COLORS[s.id]}>
          {formatPrice(s.stop, '')}
        </text>
      ))}
    </svg>
  );
}

export { PROFILE_COLORS };
