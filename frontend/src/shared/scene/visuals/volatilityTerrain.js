/**
 * A volatilitás-terep rácsa (tiszta függvény, three.js nélkül).
 *
 *  - x: napok (időrendben), z: horizontok (1 → 5 → 21 nap)
 *  - magasság: a horizontra normált, napi egyenértékű sigma (σ_h / √h), így a
 *    horizontok összemérhetők; a felület a legnagyobb értékre normált (0…1)
 *  - a rögzített horizontok között `subdivisions` köztes sor simítja a felületet
 *    (`known: false`); a hiányzó napi érték nem kerül kitalálásra — az a cella
 *    lyuk marad (`NaN`), és a felület ott nem rajzolódik ki
 */

export const TERRAIN_DAY_STEP = 1.5;
export const TERRAIN_ROW_STEP = 4.2;
export const TERRAIN_HEIGHT = 14;

/** Napi egyenértékű sigma; ismeretlen bemenetre NaN. */
export function dailyEquivalent(sigma, horizon) {
  return Number.isFinite(sigma) && sigma > 0 && horizon > 0 ? sigma / Math.sqrt(horizon) : Number.NaN;
}

const smooth = (t) => t * t * (3 - 2 * t);

/**
 * @param {{ horizons: number[], days: { sigma: (number|null)[], regime: object|null, originDate: string }[] }} surface
 * @param {{ subdivisions?: number }} [options]
 * @returns {{ columns: number, rows: { horizon: number|null, known: boolean, z: number }[],
 *   heights: Float32Array, levels: Float32Array, peak: number, xs: number[] }}
 *   `heights` soronként (row * columns + col), világegységben; `levels` ugyanez 0…1-re normálva
 */
export function volatilityTerrain(surface, { subdivisions = 3 } = {}) {
  const columns = surface.days.length;
  const knownRows = surface.horizons.map((horizon, h) =>
    surface.days.map((day) => dailyEquivalent(day.sigma[h], horizon)),
  );
  let peak = 0;
  for (const row of knownRows) for (const value of row) if (value > peak) peak = value;

  const rows = [];
  const values = [];
  knownRows.forEach((row, h) => {
    rows.push({ horizon: surface.horizons[h], known: true });
    values.push(row);
    if (h === knownRows.length - 1) return;
    const next = knownRows[h + 1];
    for (let s = 1; s <= subdivisions; s += 1) {
      const t = smooth(s / (subdivisions + 1));
      rows.push({ horizon: null, known: false });
      values.push(row.map((value, c) => value + (next[c] - value) * t)); // NaN tovább terjed: lyuk marad
    }
  });

  const offset = ((rows.length - 1) * TERRAIN_ROW_STEP) / 2;
  rows.forEach((row, r) => {
    row.z = r * TERRAIN_ROW_STEP - offset;
  });
  const levels = new Float32Array(rows.length * columns);
  const heights = new Float32Array(rows.length * columns);
  values.forEach((row, r) =>
    row.forEach((value, c) => {
      const level = peak > 0 ? value / peak : Number.NaN;
      levels[r * columns + c] = level;
      heights[r * columns + c] = level * TERRAIN_HEIGHT;
    }),
  );
  const xOffset = ((columns - 1) * TERRAIN_DAY_STEP) / 2;
  const xs = surface.days.map((_, c) => c * TERRAIN_DAY_STEP - xOffset);
  return { columns, rows, heights, levels, peak, xs };
}

/**
 * A rezsimek összefüggő szakaszai az idővonalon (csak a rögzített napok).
 * @returns {{ state: string, label: string, from: number, to: number }[]}
 */
export function regimeSpans(days) {
  const spans = [];
  days.forEach((day, index) => {
    const state = day.regime?.state ?? null;
    const last = spans[spans.length - 1];
    if (state && last && last.state === state && last.to === index - 1) last.to = index;
    else if (state) spans.push({ state, label: day.regime.label ?? state, from: index, to: index });
  });
  return spans;
}
