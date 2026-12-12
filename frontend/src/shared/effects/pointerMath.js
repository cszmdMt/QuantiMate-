/**
 * A mutatókövető felületi effektek geometriája (tiszta függvények, DOM nélkül).
 */

/**
 * Enyhe 3D-döntés: a kurzor felé „billen” a kártya. A középen nulla, a
 * széleken ±maxDeg. A kimenet CSS-fokban értendő (rotateX, rotateY).
 * @returns {{ rotateX: number, rotateY: number }}
 */
export function tiltFor(localX, localY, width, height, maxDeg = 2.5) {
  if (!(width > 0) || !(height > 0)) return { rotateX: 0, rotateY: 0 };
  const nx = Math.max(-1, Math.min(1, (localX / width) * 2 - 1));
  const ny = Math.max(-1, Math.min(1, (localY / height) * 2 - 1));
  // A felső szél felé mutatva a kártya teteje hátrabillen (pozitív rotateX).
  return { rotateX: round(-ny * maxDeg), rotateY: round(nx * maxDeg) };
}

/**
 * Mágneses vonzás: a gomb a hatósugáron belül a kurzor felé mozdul, a
 * középponthoz közel a legerősebben, a sugár szélén elhalóan.
 * @param {number} dx a kurzor és a gomb középpontjának vízszintes távolsága (px)
 * @param {number} dy függőleges távolság (px)
 * @returns {{ x: number, y: number }} eltolás képpontban
 */
export function magneticOffset(dx, dy, radius = 80, maxShift = 5) {
  const distance = Math.hypot(dx, dy);
  if (distance >= radius || distance === 0) return { x: 0, y: 0 };
  const falloff = 1 - distance / radius;
  const pull = (maxShift * falloff) / distance;
  return { x: round(dx * pull), y: round(dy * pull) };
}

/** Az elem a megadott szélesség alatt dönthető (nagy panelek nem billennek). */
export function isTiltable(width, maxWidth = 560) {
  return width > 0 && width <= maxWidth;
}

function round(value) {
  return Math.round(value * 1000) / 1000 || 0;
}
