import { useMemo, useState } from 'react';
import { useElementWidth } from '../../../shared/hooks/useElementWidth.js';
import { SERIES_COLORS } from './PairLossChart.jsx';
import './SelectionFlow.css';

const HEIGHT = 340;
const PAD_Y = 14;
const NODE_W = 6;
const GAP = 10;
const LABEL_SPACE = 190;

/** Oszloppozíciók a tényleges szélességhez: a két szélen helyet hagy a feliratoknak. */
function columnsFor(width) {
  const left = Math.min(LABEL_SPACE, width * 0.3);
  const right = width - Math.min(LABEL_SPACE, width * 0.3) - NODE_W;
  return { left, center: (left + right) / 2, right };
}
const TARGET_COLORS = { price: '#fb7185', volatility: '#c084fc' };
const BUCKET_COLORS = { none: '#64748b', few: '#4ade80', mid: '#38bdf8', many: '#fbbf24' };

function stackColumn(nodes, scale, x) {
  let y = PAD_Y;
  return nodes.map((node) => {
    const height = Math.max(2, node.runs * scale);
    const placed = { ...node, x, y, height, inCursor: y, outCursor: y };
    y += height + GAP;
    return placed;
  });
}

function ribbon(x0, y0, h0, x1, y1, h1) {
  const mid = (x0 + x1) / 2;
  return `M${x0},${y0}C${mid},${y0} ${mid},${y1} ${x1},${y1}L${x1},${y1 + h1}C${mid},${y1 + h1} ${mid},${y0 + h0} ${x0},${y0 + h0}Z`;
}

function centerline(x0, y0, x1, y1) {
  const mid = (x0 + x1) / 2;
  return `M${x0},${y0}C${mid},${y0} ${mid},${y1} ${x1},${y1}`;
}

/** A csokornyakkendő-folyamábra geometriája egy verzióhoz. */
function layout(flow, width) {
  const COLUMN_X = columnsFor(width);
  const totals = [flow.left, flow.center, flow.right].map((column) => column.reduce((sum, n) => sum + n.runs, 0));
  const usable = (count) => HEIGHT - PAD_Y * 2 - GAP * Math.max(0, count - 1);
  const scale = Math.min(
    usable(flow.left.length) / totals[0],
    usable(flow.center.length) / totals[1],
    usable(flow.right.length) / totals[2],
  );
  const left = stackColumn(flow.left, scale, COLUMN_X.left);
  const center = stackColumn(flow.center, scale, COLUMN_X.center);
  const right = stackColumn(flow.right, scale, COLUMN_X.right);
  const byId = (list) => new Map(list.map((n) => [n.id, n]));
  const L = byId(left);
  const C = byId(center);
  const R = byId(right);

  const links = [];
  // Bal → közép: a jellemzőcsoport kimenete és a sáv bemenete rendezetten egymás alá.
  for (const link of [...flow.inbound].sort((a, b) => flow.center.findIndex((n) => n.id === a.to) - flow.center.findIndex((n) => n.id === b.to))) {
    const from = L.get(link.from);
    const to = C.get(link.to);
    const h = link.runs * scale;
    links.push({ ...link, side: 'in', h, path: ribbon(from.x + NODE_W, from.outCursor, h, to.x, to.inCursor, h), line: centerline(from.x + NODE_W, from.outCursor + h / 2, to.x, to.inCursor + h / 2) });
    from.outCursor += h;
    to.inCursor += h;
  }
  for (const link of flow.outbound) {
    const from = C.get(link.from);
    const to = R.get(link.to);
    const h = link.runs * scale;
    links.push({ ...link, side: 'out', h, path: ribbon(from.x + NODE_W, from.outCursor, h, to.x, to.inCursor, h), line: centerline(from.x + NODE_W, from.outCursor + h / 2, to.x, to.inCursor + h / 2) });
    from.outCursor += h;
    to.inCursor += h;
  }
  return { left, center, right, links };
}

/**
 * Modellválasztási folyamábra: melyik jellemzőcsoportot és hány LightGBM-fát
 * választott a modell sávonként. Valós gyakoriságok a közzétett futásokból.
 */
export default function SelectionFlow({ selection }) {
  const versions = selection.versions;
  const [version, setVersion] = useState(versions.at(-1));
  const [hover, setHover] = useState(null);
  const [frameRef, width] = useElementWidth();
  const geometry = useMemo(() => layout(selection.flowFor(version), width), [selection, version, width]);
  const color = SERIES_COLORS[version] ?? '#38bdf8';
  const isLit = (link) => !hover || link.from === hover || link.to === hover;

  return (
    <section className="qm-flow" style={{ '--flow-color': color }}>
      <header className="qm-flow__header">
        <div>
          <h2 className="qm-flow__title">MODEL SELECTION FLOW</h2>
          <p className="qm-flow__caption">
            feature group → band → LightGBM trees · {geometry.center.reduce((s, n) => s + n.runs, 0).toLocaleString('en-US')} runs
          </p>
        </div>
        <div className="qm-flow__toggle">
          {versions.map((v) => (
            <button key={v} type="button" className="qm-dash-button" aria-pressed={v === version} onClick={() => setVersion(v)}>
              {v}
            </button>
          ))}
        </div>
      </header>

      <div ref={frameRef} className="qm-flow__frame">
      <svg className="qm-flow__svg" width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={`${version} modellválasztási folyamábra`}>
        <defs>
          <linearGradient id="qm-flow-in" x1="0" x2="1">
            <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.12" />
            <stop offset="100%" stopColor={color} stopOpacity="0.3" />
          </linearGradient>
          <linearGradient id="qm-flow-out" x1="0" x2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.3" />
            <stop offset="100%" stopColor="#e2e8f0" stopOpacity="0.1" />
          </linearGradient>
        </defs>

        <g className="qm-flow__links">
          {geometry.links.map((link) => (
            <g key={`${link.side}-${link.from}-${link.to}`} className="qm-flow__link" data-lit={isLit(link)}>
              <path d={link.path} fill={`url(#qm-flow-${link.side})`} />
              <path d={link.line} className="qm-flow__pulse" style={{ strokeWidth: Math.min(2.4, Math.max(0.8, link.h / 6)) }} />
              <title>{`${link.from} → ${link.to}: ${link.runs} runs`}</title>
            </g>
          ))}
        </g>

        {[...geometry.left, ...geometry.center, ...geometry.right].map((node) => {
          const column = geometry.left.includes(node) ? 'left' : geometry.right.includes(node) ? 'right' : 'center';
          const fill =
            column === 'center' ? TARGET_COLORS[node.target] : column === 'right' ? BUCKET_COLORS[node.id] : '#94a3b8';
          const labelX = column === 'left' ? node.x - 10 : node.x + NODE_W + 10;
          return (
            <g
              key={`${column}-${node.id}`}
              className="qm-flow__node"
              data-dim={hover !== null && hover !== node.id}
              onMouseEnter={() => setHover(node.id)}
              onMouseLeave={() => setHover(null)}
            >
              <rect x={node.x} y={node.y} width={NODE_W} height={node.height} rx={2} fill={fill} />
              <text
                x={labelX}
                y={node.y + node.height / 2}
                textAnchor={column === 'left' ? 'end' : 'start'}
                className={`qm-flow__label qm-flow__label--${column}`}
                style={column === 'center' ? { fill } : undefined}
              >
                {node.label}
                <tspan className="qm-flow__count"> {node.runs.toLocaleString('en-US')}</tspan>
              </text>
            </g>
          );
        })}
      </svg>
      </div>

      <p className="qm-flow__note">
        Bal oldalon a választott jellemzőcsoport, jobb oldalon a választott fák száma — sávonként mindkettő a valós
        gyakoriság (30 dátumpár × 50 seed). A két oldal külön-külön peremeloszlás: azt nem állítja, melyik csoporthoz hány
        fa tartozott.
      </p>
    </section>
  );
}
