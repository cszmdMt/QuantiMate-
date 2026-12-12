/**
 * Kulcs–érték tároló adapter (Adapter minta) a böngésző `localStorage`-a fölött.
 * Privát ablakban vagy letiltott tárolásnál a hívás nem dob kivételt: a
 * beállítás ilyenkor csak a memóriában, erre a munkamenetre él.
 */
export class SafeStorage {
  #backend;
  #memory = new Map();

  /** @param {Storage|null} backend például `window.localStorage`; `null` esetén csak memória */
  constructor(backend = SafeStorage.#defaultBackend()) {
    this.#backend = backend;
  }

  static #defaultBackend() {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  }

  get(key, fallback = null) {
    try {
      const value = this.#backend?.getItem(key);
      if (value !== null && value !== undefined) return value;
    } catch {
      // a tároló nem olvasható: a memóriabeli érték számít
    }
    return this.#memory.has(key) ? this.#memory.get(key) : fallback;
  }

  set(key, value) {
    this.#memory.set(key, String(value));
    try {
      this.#backend?.setItem(key, String(value));
    } catch {
      // a tároló nem írható: a memóriabeli érték megmarad
    }
  }

  /** Igaz/hamis jelző kényelmi olvasása (`'1'` = igaz). */
  getFlag(key, fallback = false) {
    const value = this.get(key);
    if (value === null) return fallback;
    return value === '1';
  }

  setFlag(key, on) {
    this.set(key, on ? '1' : '0');
  }
}
