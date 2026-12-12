import { SafeStorage } from '../storage/SafeStorage.js';
import { AmbientDrone } from './AmbientDrone.js';
import { DEFAULT_CUES } from './SoundCues.js';
import { SpeechAnnouncer } from './SpeechAnnouncer.js';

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
  ambient: Object.freeze({ label: 'HÁTTÉR', hint: 'Halk, folyamatos zúgás, amely a piaci hangulatot követi.', defaultOn: false }),
  voice: Object.freeze({ label: 'FELOLVASÁS', hint: 'Riasztáskor magyarul felolvassa, mi történt.', defaultOn: false }),
});

export const categoryStorageKey = (category) => `qm.sound.cat.${category}`;

const clampVolume = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : DEFAULT_VOLUME;
};

const defaultAmbientFactory = (ctx, output) => new AmbientDrone(ctx, output);

const defaultContextFactory = () => {
  const AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  return AudioContextClass ? new AudioContextClass() : null;
};

/**
 * Hangmotor (Facade + Observer): alapból KIKAPCSOLVA. Bekapcsolás után az
 * AudioContext csak az első lejátszáskor jön létre (a böngésző felhasználói
 * interakciót vár). A hangjelek Strategy-objektumok; a motor ütemezi, fojtja
 * (azonos hang ne szóljon túl sűrűn), csoportonként szűri, és a közös
 * hangerőn át vezeti őket. A háttér-ambient (külön csoport) a legutóbb kapott
 * hangulatot követi, és csak bekapcsolt motornál és csoportnál szól.
 */
export class SoundEngine {
  #storage;
  #createContext;
  #cues;
  #createAmbient;
  #announcer;
  #ambient = null;
  #mood = null;
  #ctx = null;
  #master = null;
  #enabled;
  #volume;
  #categories;
  #snapshot;
  #lastPlayed = new Map();
  #listeners = new Set();

  /**
   * @param {{ storage?: SafeStorage, createContext?: () => AudioContext|null, cues?: Record<string, object>,
   *   createAmbient?: (ctx: AudioContext, output: AudioNode) => AmbientDrone, announcer?: SpeechAnnouncer }} [options]
   */
  constructor({
    storage = new SafeStorage(),
    createContext = defaultContextFactory,
    cues = DEFAULT_CUES,
    createAmbient = defaultAmbientFactory,
    announcer = new SpeechAnnouncer(),
  } = {}) {
    this.#storage = storage;
    this.#createContext = createContext;
    this.#cues = cues;
    this.#createAmbient = createAmbient;
    this.#announcer = announcer;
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
    this.#syncAmbient();
    if (!this.#enabled) {
      this.#ctx?.suspend?.();
      this.#announcer.cancel();
    }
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
    if (category === 'voice' && !this.#categories.voice) this.#announcer.cancel();
    this.#syncAmbient();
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

  /** Elérhető-e a csoport ebben a böngészőben (a felolvasáshoz beszédszintézis kell). */
  isCategoryAvailable(category) {
    if (category === 'voice') return this.#announcer.supported;
    return category in SOUND_CATEGORIES;
  }

  /**
   * Rövid szöveg felolvasása (bekapcsolt motornál és felolvasás-csoportnál),
   * a közös hangerővel.
   * @returns {boolean} elindult-e
   */
  announce(text) {
    if (!this.#enabled || !this.isCategoryEnabled('voice')) return false;
    return this.#announcer.speak(text, { volume: this.#volume });
  }

  /** Szól-e most a háttér-ambient. */
  get ambientRunning() {
    return Boolean(this.#ambient?.running);
  }

  /** A háttér hangulata (`SceneMood`); a futó ambient átúszik bele. */
  setMood(mood) {
    this.#mood = mood ?? null;
    if (this.#ambient) this.#ambient.setMood(this.#mood);
    else this.#syncAmbient();
  }

  /**
   * Felhasználói interakcióra hívandó: a böngésző a hangot csak ezután engedi,
   * ezért egy korábban (oldalbetöltéskor) felfüggesztett hangkörnyezetet folytat.
   */
  unlock() {
    if (!this.#enabled || !this.#ctx) return;
    if (this.#ctx.state === 'suspended') this.#ctx.resume?.();
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #syncAmbient() {
    const wanted = this.#enabled && this.isCategoryEnabled('ambient') && this.#mood !== null;
    if (!wanted) {
      this.#ambient?.stop();
      this.#ambient = null;
      return;
    }
    if (this.#ambient) return;
    const ctx = this.#context();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume?.();
    this.#ambient = this.#createAmbient(ctx, this.#master);
    this.#ambient.start(this.#mood);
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
