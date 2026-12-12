/**
 * A háttér „hangulata” a piac és a modell állapotából (tiszta JS, Strategy).
 *
 * Bemenet: a rögzített rezsim, a mai ingadozás a megszokotthoz képest
 * (`vsTypical`) és a bizalmi szint. Kimenet: a jelenet finom paraméterei —
 * a háttér sosem jelez önállóan adatot, csak a már kiírt állapotot erősíti:
 *
 *  - tempo:     a háttér-animáció sebességszorzója (nyugodt piac lassabb)
 *  - glow:      többlet-ragyogás (bloom) a feszült állapotban
 *  - grain:     filmszemcse — alacsony bizalomnál „zajosabb” a kép
 *  - unrest:    0…1 összesített nyugtalanság (pl. a hang és a lüktetés számára)
 *
 * Ismeretlen bemenet semleges hangulatot ad (nem találunk ki állapotot).
 */

export const NEUTRAL_MOOD = Object.freeze({ tempo: 1, glow: 0, grain: 0, unrest: 0, tone: 'neutral' });

/** Rezsimenkénti alap-nyugtalanság (Strategy-tábla). */
const REGIME_UNREST = Object.freeze({
  calm: 0,
  normal: 0.2,
  trend_up: 0.3,
  trend_down: 0.55,
  turbulent: 0.9,
});

/** Bizalmi szintenkénti többlet-szemcse. */
const TRUST_GRAIN = Object.freeze({ high: 0, medium: 0.02, low: 0.055, unknown: 0 });

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** A mai ingadozás a megszokotthoz képest → 0…1 (1.0 = átlagos = 0.25; 2× vagy több = 1). */
function volatilityUnrest(vsTypical) {
  if (!Number.isFinite(vsTypical) || vsTypical <= 0) return null;
  return clamp(0.25 + (vsTypical - 1) * 0.75, 0, 1);
}

/**
 * @param {{ regime?: string|null, vsTypical?: number|null, trust?: string|null }} [input]
 */
export function sceneMood({ regime = null, vsTypical = null, trust = null } = {}) {
  const parts = [REGIME_UNREST[regime], volatilityUnrest(vsTypical)].filter((value) => value !== undefined && value !== null);
  const grain = TRUST_GRAIN[trust] ?? 0;
  if (parts.length === 0 && grain === 0) return NEUTRAL_MOOD;

  const unrest = parts.length ? parts.reduce((sum, value) => sum + value, 0) / parts.length : 0;
  return Object.freeze({
    tempo: Number((0.75 + unrest * 0.65).toFixed(3)),
    glow: Number((unrest * 0.22).toFixed(3)),
    grain,
    unrest: Number(unrest.toFixed(3)),
    tone: unrest >= 0.7 ? 'tense' : unrest <= 0.15 ? 'calm' : 'neutral',
  });
}

/** Két hangulat simított keveréke (a jelenet így nem ugrik, hanem átúszik). */
export function blendMood(from, to, t) {
  const k = clamp(t, 0, 1);
  const mix = (key) => from[key] + (to[key] - from[key]) * k;
  return { tempo: mix('tempo'), glow: mix('glow'), grain: mix('grain'), unrest: mix('unrest'), tone: k < 0.5 ? from.tone : to.tone };
}
