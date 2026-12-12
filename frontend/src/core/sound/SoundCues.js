/**
 * Hangjelek (Strategy minta): mindegyik a saját hangját szintetizálja WebAudio
 * csomópontokból — hangfájl és külső csomag nélkül. Halk, rövid, „HUD” jellegű
 * hangok; a közös interfész: `schedule(ctx, output, at)`.
 */

class SoundCue {
  /** Legalább ennyi idő teljen el két azonos hang között (másodperc). */
  minInterval = 0.08;

  // eslint-disable-next-line no-unused-vars
  schedule(ctx, output, at) {
    throw new Error(`${this.constructor.name}.schedule() nincs megvalósítva`);
  }

  /** Burkológörbés oszcillátor (közös segéd). */
  tone(ctx, output, { at, type = 'sine', from, to = from, duration, peak = 0.2, attack = 0.005 }) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + duration);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain).connect(output);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  /** Szűrt zajlöket (suhogás). */
  noise(ctx, output, { at, duration, from, to, peak = 0.12, q = 0.9 }) {
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + duration * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    source.connect(filter).connect(gain).connect(output);
    source.start(at);
    source.stop(at + duration + 0.02);
  }
}

/** Felületi kattanás: rövid, magas szinuszpötty. */
export class TickCue extends SoundCue {
  minInterval = 0.04;

  schedule(ctx, output, at) {
    this.tone(ctx, output, { at, from: 1850, to: 1400, duration: 0.05, peak: 0.08 });
  }
}

/** Megerősítés: két hangú, felfelé lépő csilingelés (nagy terc). */
export class ConfirmCue extends SoundCue {
  schedule(ctx, output, at) {
    this.tone(ctx, output, { at, type: 'triangle', from: 660, duration: 0.18, peak: 0.12 });
    this.tone(ctx, output, { at: at + 0.07, type: 'triangle', from: 831, duration: 0.24, peak: 0.1 });
  }
}

/** Oldalváltás: lágy, lefelé ívelő suhanás. */
export class NavigateCue extends SoundCue {
  minInterval = 0.4;

  schedule(ctx, output, at) {
    this.noise(ctx, output, { at, duration: 0.55, from: 2400, to: 420, peak: 0.09 });
    this.tone(ctx, output, { at, from: 220, to: 140, duration: 0.5, peak: 0.05 });
  }
}

/** Warp-ugrás: felfelé söprő zaj és szinusz. */
export class WarpCue extends SoundCue {
  minInterval = 0.6;

  schedule(ctx, output, at) {
    this.noise(ctx, output, { at, duration: 0.9, from: 300, to: 5200, peak: 0.1, q: 1.4 });
    this.tone(ctx, output, { at, type: 'sawtooth', from: 90, to: 520, duration: 0.8, peak: 0.025 });
  }
}

/** Riasztás: két lefelé lépő, kissé érdes hang — figyelemfelhívó, nem bántó. */
export class AlertCue extends SoundCue {
  minInterval = 1.5;

  schedule(ctx, output, at) {
    this.tone(ctx, output, { at, type: 'square', from: 880, duration: 0.16, peak: 0.05 });
    this.tone(ctx, output, { at: at + 0.18, type: 'square', from: 587, duration: 0.28, peak: 0.05 });
    this.tone(ctx, output, { at: at + 0.18, from: 293, duration: 0.4, peak: 0.08 });
  }
}

export const DEFAULT_CUES = Object.freeze({
  tick: new TickCue(),
  confirm: new ConfirmCue(),
  navigate: new NavigateCue(),
  warp: new WarpCue(),
  alert: new AlertCue(),
});
