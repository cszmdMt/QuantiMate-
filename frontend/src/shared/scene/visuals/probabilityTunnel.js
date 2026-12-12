/**
 * A valószínűségi alagút geometriája (tiszta függvény, three.js nélkül).
 *
 * Az x tengely a kereskedési napok (0 = az előrejelzés napja, negatív = múlt,
 * pozitív = jövő). Minden szelet egy kör keresztmetszet: középpontja a sáv
 * közepe, sugara a sáv fél szélessége — az árat a mai záróárhoz viszonyított
 * hozamként vetítjük (y). A kör a sáv szélességét mutatja; a z irány csak a
 * térhatást adja, nem önálló adat.
 *
 *  - múlt: a napló 1 napos 90 %-os sávjai a céldátumukon, és a realizált ár szála
 *  - jövő: a legfrissebb előrejelzés 1/5/21 napos 50 % és 90 % sávja; a köztes
 *    napok a szomszédos horizontok között lineárisan interpoláltak (`known: false`)
 */

export const DAY_UNIT = 1.6;
export const RETURN_UNIT = 60; // 1 % hozam = 0.6 egység

/** @param {number} price @param {number} origin */
function toY(price, origin) {
  return (price / origin - 1) * RETURN_UNIT;
}

/**
 * @param {{
 *   originPrice: number,
 *   horizons: { horizon: number, band90: [number, number], band50: [number, number], median: number }[],
 * }} forecast
 * @param {{ lower: number, upper: number, realized: number|null, insideBand: boolean|null, originDate?: string, targetDate?: string }[]} history
 *   a napló bejegyzései időrendben (a legutóbbi, még nyitott bejegyzés a mai előrejelzés — kimarad)
 */
export function probabilityTunnel(forecast, history = []) {
  const origin = forecast.originPrice;
  const slices = [];
  const thread = [];

  // Múlt: a k. bejegyzés céldátuma az utolsó (mai) bejegyzéshez képest k - last + 1 nap.
  const last = history.length - 1;
  history.forEach((entry, k) => {
    const day = k - last + 1;
    if (day > 0) return; // a mai, még nyitott 1 napos előrejelzés a jövő része
    if (Number.isFinite(entry.lower) && Number.isFinite(entry.upper)) {
      const lo = toY(entry.lower, origin);
      const hi = toY(entry.upper, origin);
      slices.push({ x: day * DAY_UNIT, day, center: (lo + hi) / 2, r90: Math.abs(hi - lo) / 2, r50: null, kind: 'history', known: true, entry });
    }
    if (Number.isFinite(entry.realized)) {
      thread.push({ x: day * DAY_UNIT, day, y: toY(entry.realized, origin), inside: entry.insideBand, entry });
    }
  });

  // Jövő: 0. nap = a mai záró (nulla szélesség), utána a horizontok és a köztes napok.
  const known = [...forecast.horizons]
    .filter((h) => Number.isFinite(h.horizon) && h.horizon > 0)
    .sort((a, b) => a.horizon - b.horizon)
    .map((h) => ({
      day: h.horizon,
      lo90: toY(h.band90[0], origin),
      hi90: toY(h.band90[1], origin),
      lo50: toY(h.band50[0], origin),
      hi50: toY(h.band50[1], origin),
      med: Number.isFinite(h.median) ? toY(h.median, origin) : 0,
      horizon: h,
    }));
  const anchors = [{ day: 0, lo90: 0, hi90: 0, lo50: 0, hi50: 0, med: 0, horizon: null }, ...known];
  for (let a = 0; a < anchors.length - 1; a += 1) {
    const from = anchors[a];
    const to = anchors[a + 1];
    for (let day = from.day; day < to.day; day += 1) {
      if (day === 0 && a > 0) continue;
      const t = (day - from.day) / (to.day - from.day);
      slices.push(futureSlice(day, from, to, t, day === from.day && from.horizon !== null ? from.horizon : null));
    }
  }
  const tail = anchors[anchors.length - 1];
  if (tail.horizon) slices.push(futureSlice(tail.day, tail, tail, 0, tail.horizon));

  return { slices, thread, originY: 0, futureDays: tail.day, historyDays: Math.max(0, -Math.min(0, ...slices.map((s) => s.day))) };
}

function futureSlice(day, from, to, t, horizon) {
  const mix = (key) => from[key] + (to[key] - from[key]) * t;
  const lo90 = mix('lo90');
  const hi90 = mix('hi90');
  const lo50 = mix('lo50');
  const hi50 = mix('hi50');
  return {
    x: day * DAY_UNIT,
    day,
    center: (lo90 + hi90) / 2,
    r90: Math.abs(hi90 - lo90) / 2,
    r50: Math.abs(hi50 - lo50) / 2,
    center50: (lo50 + hi50) / 2,
    median: mix('med'),
    kind: 'future',
    known: horizon !== null,
    horizon,
  };
}
