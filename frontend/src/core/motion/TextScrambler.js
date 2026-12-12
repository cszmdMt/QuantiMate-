/**
 * „Dekódolódó” szöveg: a végleges érték betűzajból áll össze balról jobbra.
 *
 * Tiszta, determinisztikus függvény a haladás (0..1) és egy mag (seed)
 * alapján — nincs benne időzítő, így bármilyen hajtómotorral (rAF, idővonal)
 * használható és tesztelhető. A szóközök, írásjelek és a tizedesjel a helyükön
 * maradnak, hogy a szöveg szélessége és tagolása ne ugráljon.
 */

const GLYPHS = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ#%$/<>*+=';
const DIGITS = '0123456789';
const STABLE = /[\s.,:;·\-–—+%$€()[\]/|'"!?]/;

/** Kis, gyors determinisztikus álvéletlen (mulberry32 egy lépése). */
function hash(seed) {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * @param {string} text a végleges szöveg
 * @param {number} progress 0..1 — 0: teljes zaj, 1: a végleges szöveg
 * @param {{ seed?: number, spread?: number }} [options]
 *   `spread`: mekkora sávban „hullámzik” a zaj a már kész rész előtt (0..1)
 * @returns {string}
 */
export function scrambleFrame(text, progress, { seed = 0, spread = 0.35 } = {}) {
  const value = String(text ?? '');
  if (progress >= 1 || value.length === 0) return value;
  const p = Math.max(0, progress);
  const length = value.length;
  let out = '';
  for (let i = 0; i < length; i += 1) {
    const char = value[i];
    if (STABLE.test(char)) {
      out += char;
      continue;
    }
    // Minden karakter a saját pillanatában „áll be”: balról jobbra, enyhe szórással.
    const settleAt = (i / length) * (1 - spread) + hash(seed * 131 + i) * spread;
    if (p >= settleAt + spread * 0.5) {
      out += char;
      continue;
    }
    const pool = DIGITS.includes(char) ? DIGITS : GLYPHS;
    // A zaj képkockánként változik: a haladást lépcsőzve kapja a hash.
    const frame = Math.floor(p * 40);
    out += pool[Math.floor(hash(seed * 977 + i * 31 + frame) * pool.length)];
  }
  return out;
}

/** Igaz, ha a szöveg már a végleges állapotában van. */
export function isSettled(text, progress) {
  return progress >= 1 || String(text ?? '').length === 0;
}
