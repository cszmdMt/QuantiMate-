/**
 * Mozgásívek: [0, 1] → [0, 1] függvények (t = 0-nál 0, t = 1-nél 1).
 * Egy helyen vannak, hogy a 3D kamera, a vásznak és a DOM-áttűnések
 * ugyanabban a ritmusban mozogjanak (a CSS-oldali párjuk a global.css tokenjei).
 */

const clamp01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t);

export const Easing = Object.freeze({
  linear: (t) => clamp01(t),
  inQuad: (t) => clamp01(t) ** 2,
  outQuad: (t) => {
    const x = clamp01(t);
    return 1 - (1 - x) * (1 - x);
  },
  inOutCubic: (t) => {
    const x = clamp01(t);
    return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
  },
  outCubic: (t) => 1 - (1 - clamp01(t)) ** 3,
  inCubic: (t) => clamp01(t) ** 3,
  /** A --qm-ease-out tokennek megfelelő, gyorsan induló, hosszan lassuló ív. */
  outExpo: (t) => {
    const x = clamp01(t);
    return x === 1 ? 1 : 1 - 2 ** (-10 * x);
  },
  inExpo: (t) => {
    const x = clamp01(t);
    return x === 0 ? 0 : 2 ** (10 * x - 10);
  },
  /** Enyhe túllendülés a végén (rugós megérkezés). */
  outBack: (t) => {
    const x = clamp01(t);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2;
  },
  /** Fel és vissza: 0 → 1 → 0 (impulzusokhoz, pl. a warp erőssége). */
  pulse: (t) => Math.sin(Math.PI * clamp01(t)),
});

/** Lineáris interpoláció. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Az `x` helye az [a, b] szakaszon, [0, 1]-re vágva. */
export function progressBetween(a, b, x) {
  if (b === a) return x >= b ? 1 : 0;
  return clamp01((x - a) / (b - a));
}

/** Képkocka-független exponenciális közelítés (`rate` 1/s): mindig ugyanolyan gyors, bármilyen FPS-nél. */
export function damp(current, target, rate, dt) {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export { clamp01 };
