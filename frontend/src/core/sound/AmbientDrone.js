/**
 * Háttér-ambient: halk, folyamatos, szintetizált zúgás, amely a háttér
 * hangulatát (`SceneMood`) követi — hangfájl nélkül, WebAudio csomópontokból.
 *
 * Nyugodt piacon mély, sötét és lassan lélegző; feszült piacon világosabb,
 * gyorsabban hullámzik, és a két hangja kissé elhangolódik (lebegés). A hang
 * sosem jelez önállóan adatot, csak a már kiírt állapotot kíséri.
 */

const clamp01 = (value) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

/** Alaphang (A1) és kvintje. */
export const AMBIENT_ROOT_HZ = 55;

/**
 * A hangulat → zúgás paraméterei (tiszta függvény).
 * @param {{ unrest?: number }} [mood]
 * @returns {{ cutoff: number, detune: number, gain: number, lfoRate: number, lfoDepth: number }}
 */
export function ambientParams(mood) {
  const unrest = clamp01(mood?.unrest ?? 0);
  return Object.freeze({
    cutoff: Math.round(220 + unrest * 900),
    detune: Number((4 + unrest * 22).toFixed(2)),
    gain: Number((0.035 + unrest * 0.02).toFixed(4)),
    lfoRate: Number((0.05 + unrest * 0.25).toFixed(3)),
    lfoDepth: Math.round(60 + unrest * 220),
  });
}

/** Ennyi idő alatt úszik át egyik hangulatból a másikba (másodperc, időállandó). */
const GLIDE = 1.6;
const FADE_IN = 2.5;
const FADE_OUT = 0.8;

export class AmbientDrone {
  #ctx;
  #output;
  #nodes = null;

  /** @param {AudioContext} ctx @param {AudioNode} output */
  constructor(ctx, output) {
    this.#ctx = ctx;
    this.#output = output;
  }

  get running() {
    return this.#nodes !== null;
  }

  /** Elindítja a zúgást lágy felúszással. */
  start(mood) {
    if (this.#nodes) return;
    const ctx = this.#ctx;
    const p = ambientParams(mood);
    const now = ctx.currentTime;

    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.setTargetAtTime(p.gain, now, FADE_IN / 3);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(p.cutoff, now);

    const root = ctx.createOscillator();
    root.type = 'sine';
    root.frequency.setValueAtTime(AMBIENT_ROOT_HZ, now);

    const fifth = ctx.createOscillator();
    fifth.type = 'triangle';
    fifth.frequency.setValueAtTime(AMBIENT_ROOT_HZ * 1.5, now);
    fifth.detune.setValueAtTime(p.detune, now);

    const air = ctx.createOscillator();
    air.type = 'sawtooth';
    air.frequency.setValueAtTime(AMBIENT_ROOT_HZ * 2, now);
    air.detune.setValueAtTime(-p.detune, now);
    const airGain = ctx.createGain();
    airGain.gain.value = 0.25;

    // Lassú „lélegzés”: az LFO a szűrő vágási frekvenciáját hullámoztatja.
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(p.lfoRate, now);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(p.lfoDepth, now);
    lfo.connect(lfoDepth).connect(filter.frequency);

    root.connect(filter);
    fifth.connect(filter);
    air.connect(airGain).connect(filter);
    filter.connect(out).connect(this.#output);

    const sources = [root, fifth, air, lfo];
    for (const source of sources) source.start(now);
    this.#nodes = { out, filter, fifth, air, lfo, lfoDepth, sources };
  }

  /** Átúszik az új hangulatba (ugrás nélkül). */
  setMood(mood) {
    if (!this.#nodes) return;
    const p = ambientParams(mood);
    const now = this.#ctx.currentTime;
    const { out, filter, fifth, air, lfo, lfoDepth } = this.#nodes;
    out.gain.setTargetAtTime(p.gain, now, GLIDE);
    filter.frequency.setTargetAtTime(p.cutoff, now, GLIDE);
    fifth.detune.setTargetAtTime(p.detune, now, GLIDE);
    air.detune.setTargetAtTime(-p.detune, now, GLIDE);
    lfo.frequency.setTargetAtTime(p.lfoRate, now, GLIDE);
    lfoDepth.gain.setTargetAtTime(p.lfoDepth, now, GLIDE);
  }

  /** Lágy lehalkítás, majd a források leállítása. */
  stop() {
    if (!this.#nodes) return;
    const now = this.#ctx.currentTime;
    const { out, sources } = this.#nodes;
    out.gain.setTargetAtTime(0.0001, now, FADE_OUT / 4);
    for (const source of sources) source.stop(now + FADE_OUT + 0.1);
    this.#nodes = null;
  }
}
