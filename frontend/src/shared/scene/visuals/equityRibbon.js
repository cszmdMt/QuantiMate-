/**
 * A tőkegörbe-szalag geometriája (tiszta függvény, three.js nélkül).
 *
 *  - x: idő (egyenletes lépés a pontok között, a teljes hossz rögzített)
 *  - y: a tőke logaritmusa (log-skálán az azonos százalékos mozgás azonos magas)
 *  - drawdown: az addigi csúcshoz mért visszaesés (0 vagy negatív); a szalag
 *    ebben szélesedik és színeződik — ez az egyetlen további kódolt mennyiség
 */

export const RIBBON_LENGTH = 120;
export const RIBBON_HEIGHT = 34;
export const RIBBON_BASE_WIDTH = 1.4;
export const RIBBON_DRAWDOWN_WIDTH = 9;

/** Az addigi csúcshoz mért visszaesés pontonként. */
export function drawdowns(values) {
  let peak = Number.NEGATIVE_INFINITY;
  return values.map((value) => {
    peak = Math.max(peak, value);
    return peak > 0 ? value / peak - 1 : 0;
  });
}

/**
 * @param {{ date: string, value: number }[]} equity
 * @param {{ date: string, value: number }[] | null} [benchmark]
 */
export function equityRibbon(equity, benchmark = null) {
  const valid = equity.filter((point) => Number.isFinite(point.value) && point.value > 0);
  if (valid.length < 2) return { points: [], benchmark: [], maxDrawdown: 0, logRange: [0, 0] };

  const bench = (benchmark ?? []).filter((point) => Number.isFinite(point.value) && point.value > 0);
  const logs = [...valid, ...bench].map((point) => Math.log(point.value));
  const low = Math.min(...logs);
  const high = Math.max(...logs);
  const span = high - low || 1;
  const toY = (value) => ((Math.log(value) - low) / span - 0.5) * RIBBON_HEIGHT;
  const toX = (index, count) => (index / (count - 1) - 0.5) * RIBBON_LENGTH;

  const dd = drawdowns(valid.map((point) => point.value));
  const maxDrawdown = Math.min(0, ...dd);
  const points = valid.map((point, i) => ({
    date: point.date,
    value: point.value,
    drawdown: dd[i],
    x: toX(i, valid.length),
    y: toY(point.value),
    // a szélesség a legnagyobb visszaeséshez viszonyítva nő
    width: RIBBON_BASE_WIDTH + (maxDrawdown < 0 ? (dd[i] / maxDrawdown) * RIBBON_DRAWDOWN_WIDTH : 0),
  }));
  const benchPoints = bench.length > 1 ? bench.map((point, i) => ({ date: point.date, value: point.value, x: toX(i, bench.length), y: toY(point.value) })) : [];
  return { points, benchmark: benchPoints, maxDrawdown, logRange: [low, high] };
}
