/**
 * Keretrendszer-független grafikon-segédek (Factory): skálák és SVG-útvonalak.
 * A React-komponensek (ForecastBandChart, EquityCurveChart, DriftCusumChart)
 * ezekből építkeznek, így a geometria egy helyen tesztelhető.
 */

export const CHART_PADDING = Object.freeze({ top: 10, right: 8, bottom: 10, left: 8 });

/** Lineáris skála: [d0, d1] → [r0, r1]; üres tartománynál középre vetít. */
export function createLinearScale([d0, d1], [r0, r1]) {
  const span = d1 - d0;
  const scale = (value) => (span === 0 ? (r0 + r1) / 2 : r0 + ((value - d0) / span) * (r1 - r0));
  scale.domain = [d0, d1];
  scale.range = [r0, r1];
  return scale;
}

/** Az értékek tartománya, opcionális relatív ráhagyással. */
export function extent(values, padRatio = 0) {
  const finite = values.filter(Number.isFinite);
  if (finite.length === 0) return [0, 1];
  let min = Math.min(...finite);
  let max = Math.max(...finite);
  const pad = (max - min || Math.abs(max) || 1) * padRatio;
  min -= pad;
  max += pad;
  return [min, max];
}

/** Pontsorozat → `M x,y L …` útvonal (nem véges értékeknél megszakad). */
export function linePath(points) {
  let path = '';
  let pen = false;
  for (const [x, y] of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      pen = false;
      continue;
    }
    path += `${pen ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
    pen = true;
  }
  return path;
}

/** Felső és alsó határvonal közti sáv zárt útvonala. */
export function bandPath(upperPoints, lowerPoints) {
  if (upperPoints.length === 0) return '';
  return `${linePath(upperPoints)}L${[...lowerPoints]
    .reverse()
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join('L')}Z`;
}

/** Méretezett rajzterület a megadott viewBox-hoz. */
export function createFrame(width, height, padding = CHART_PADDING) {
  return {
    width,
    height,
    left: padding.left,
    right: width - padding.right,
    top: padding.top,
    bottom: height - padding.bottom,
  };
}
