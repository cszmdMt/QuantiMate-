import { SafeStorage } from '../storage/SafeStorage.js';
import { DEFAULT_CUES } from './SoundCues.js';

export const SOUND_STORAGE_KEY = 'qm.sound';

const defaultContextFactory = () => {
  const AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  return AudioContextClass ? new AudioContextClass() : null;
};

/**
 * Hangmotor (Facade + Observer): alapból KIKAPCSOLVA. Bekapcsolás után az
 * AudioContext csak az első lejátszáskor jön létre (a böngésző felhasználói
 * interakciót vár). A hangjelek Strategy-objektumok; a motor ütemezi, fojtja
 * (azonos hang ne szóljon túl sűrűn) és a közös hangerőn át vezeti őket.
 */
export class SoundEngine {
  #storage;
  #createContext;
  #cues;
  #ctx = null;
  #master = null;
  #enabled;
  #lastPlayed = new Map();
  #listeners = new Set();

  /**
   * @param {{ storage?: SafeStorage, createContext?: () => AudioContext|null, cues?: Record<string, object>, volume?: number }} [options]
   */
  constructor({ storage = new SafeStorage(), createContext = defaultContextFactory, cues = DEFAULT_CUES, volume = 0.55 } = {}) {
    this.#storage = storage;
    this.#createContext = createContext;
    this.#cues = cues;
    this.volume = volume;
    this.#enabled = storage.getFlag(SOUND_STORAGE_KEY, false);
  }

  get enabled() {
    return this.#enabled;
  }

  /** Van-e egyáltalán WebAudio (a kapcsoló enélkül nem jelenik meg). */
  static get supported() {
    return Boolean(globalThis.AudioContext ?? globalThis.webkitAudioContext);
  }

  setEnabled(on) {
    this.#enabled = Boolean(on);
    this.#storage.setFlag(SOUND_STORAGE_KEY, this.#enabled);
    if (this.#enabled) this.play('confirm');
    else this.#ctx?.suspend?.();
    for (const listener of this.#listeners) listener();
  }

  /**
   * Egy hangjel lejátszása. Kikapcsolt motornál, ismeretlen hangnál vagy túl
   * sűrű ismétlésnél csendben nem tesz semmit.
   * @returns {boolean} szólt-e
   */
  play(name) {
    if (!this.#enabled) return false;
    const cue = this.#cues[name];
    if (!cue) return false;
    const ctx = this.#context();
    if (!ctx) return false;
    const now = ctx.currentTime;
    const last = this.#lastPlayed.get(name);
    if (last !== undefined && now - last < cue.minInterval) return false;
    this.#lastPlayed.set(name, now);
    if (ctx.state === 'suspended') ctx.resume?.();
    cue.schedule(ctx, this.#master, now + 0.01);
    return true;
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #context() {
    if (this.#ctx) return this.#ctx;
    const ctx = this.#createContext();
    if (!ctx) return null;
    this.#master = ctx.createGain();
    this.#master.gain.value = this.volume;
    this.#master.connect(ctx.destination);
    this.#ctx = ctx;
    return ctx;
  }
}
