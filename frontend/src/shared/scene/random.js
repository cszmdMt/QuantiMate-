/**
 * Determinisztikus álvéletlen-generátor (mulberry32), hogy a háló
 * minden betöltéskor ugyanazt a sziluettet adja.
 */
export function createRng(seed = 1) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normális eloszlású minta (Box–Muller). */
export function gaussian(rng) {
  let u = 0;
  while (u === 0) u = rng();
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function randomRange(rng, min, max) {
  return min + (max - min) * rng();
}

export function clamp01(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}
