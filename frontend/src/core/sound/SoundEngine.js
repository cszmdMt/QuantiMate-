import { SafeStorage } from '../storage/SafeStorage.js';
import { DEFAULT_CUES } from './SoundCues.js';

export const SOUND_STORAGE_KEY = 'qm.sound';
export const VOLUME_STORAGE_KEY = 'qm.sound.volume';
export const DEFAULT_VOLUME = 0.55;

/**
 * Hangcsoportok és alapállapotuk (a főkapcsoló alatt). A csoportok egymástól
 * függetlenül kapcsolhatók; a beállítás `qm.sound.cat.<csoport>` kulcson él.
 */
export const SOUND_CATEGORIES = Object.freeze({
  ui: Object.freeze({ label: 'FELÜLET', hint: 'Kattanás, oldalváltás, mentés, hiba.', defaultOn: true }),
  alert: Object.freeze({ label: 'JELZÉSEK', hint: 'Riasztás, új napi előrejelzés, rezsimváltás.', defaultOn: true }),
});

export const categoryStorageKey = (category) => `qm.sound.cat.${category}`;

const clampVolume = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : DEFAULT_VOLUME;
};

const defaultContextFactory = () => {
  const AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  return AudioContextClass ? new AudioContextClass() : null;
};

/**
 * Hangmotor (Facade + Observer): alapból KIKAPCSOLVA. Bekapcsolás után az
 * AudioContext csak az első lejátszáskor jön létre (a böngésző felhasználói
 * interakciót vár). A hangjelek Strategy-objektumok; a motor ütemezi, fojtja
 * (azonos hang ne szóljon túl sűrűn), csoportonként szűri, és a közös
 * hangerőn át vezeti őket.
 */
export class SoundEngine {
  #storage;
  #createContext;
  #cues;
  #ctx = null;
  #master = null;
  #enabled;
  #volume;
  #categories;
  #snapshot;
  #lastPlayed = new Map();
  #listeners = new Set();

  /**
   * @param {{ storage?: SafeStorage, createContext?: () => AudioContext|null, cues?: Record<string, object> }} [options]
   */
  constructor({ storage = new SafeStorage(), createContext = defaultContextFactory, cues = DEFAULT_CUES } = {}) {
    this.#storage = storage;
    this.#createContext = createContext;
    this.#cues = cues;
    this.#enabled = storage.getFlag(SOUND_STORAGE_KEY, false);
    this.#volume = clampVolume(storage.get(VOLUME_STORAGE_KEY, DEFAULT_VOLUME));
    this.#categories = Object.fromEntries(
      Object.entries(SOUND_CATEGORIES).map(([id, spec]) => [id, storage.getFlag(categoryStorageKey(id), spec.defaultOn)]),
    );
    this.#refreshSnapshot();
  }

  get enabled() {
    return this.#enabled;
  }

  get volume() {
    return this.#volume;
  }

  /** Változatlan állapot-pillanatkép (React `useSyncExternalStore`-hoz): csak változáskor cserélődik. */
  get snapshot() {
    return this.#snapshot;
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
    this.#changed();
  }

  /** Közös hangerő 0…1 között; a futó hangokra is azonnal (simítva) hat. */
  setVolume(value) {
    this.#volume = clampVolume(value);
    this.#storage.set(VOLUME_STORAGE_KEY, this.#volume);
    if (this.#master && this.#ctx) this.#master.gain.setTargetAtTime(this.#volume, this.#ctx.currentTime, 0.03);
    this.#changed();
  }

  isCategoryEnabled(category) {
    return Boolean(this.#categories[category]);
  }

  setCategoryEnabled(category, on) {
    if (!(category in SOUND_CATEGORIES)) return;
    this.#categories[category] = Boolean(on);
    this.#storage.setFlag(categoryStorageKey(category), this.#categories[category]);
    this.#changed();
  }

  /**
   * Egy hangjel lejátszása. Kikapcsolt motornál vagy csoportnál, ismeretlen
   * hangnál vagy túl sűrű ismétlésnél csendben nem tesz semmit.
   * @returns {boolean} szólt-e
   */
  play(name) {
    if (!this.#enabled) return false;
    const cue = this.#cues[name];
    if (!cue || !this.isCategoryEnabled(cue.category ?? 'ui')) return false;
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

  #changed() {
    this.#refreshSnapshot();
    for (const listener of this.#listeners) listener();
  }

  #refreshSnapshot() {
    this.#snapshot = Object.freeze({ enabled: this.#enabled, volume: this.#volume, categories: Object.freeze({ ...this.#categories }) });
  }

  #context() {
    if (this.#ctx) return this.#ctx;
    const ctx = this.#createContext();
    if (!ctx) return null;
    this.#master = ctx.createGain();
    this.#master.gain.value = this.#volume;
    this.#master.connect(ctx.destination);
    this.#ctx = ctx;
    return ctx;
  }
}
