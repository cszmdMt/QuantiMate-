import { EventBus } from '../events/EventBus.js';
import { isQualityTier, lowerTier, qualityProfile, withReducedMotion } from './QualityProfiles.js';

const STORAGE_KEY = 'qm.quality';
export const AUTO = 'auto';

/**
 * A látványminőség beállítása és feloldása (Observer minta).
 *
 * - A felhasználó választása: `auto` vagy egy konkrét szint; ez a böngészőben marad.
 * - `auto` esetén a kártya alapján becsült szint az induló érték, és ha a
 *   jelenet tartósan akadozik, a beállítás munkamenetenként egy-egy szinttel
 *   takarékosabbra lép (ez nem kerül tárolásra, a következő indulás újra becsül).
 * - Kézi szintnél az automatikus visszaléptetés nem írja felül a választást.
 * - A rendszer „csökkentett mozgás” beállítása mindig erősebb a szintnél.
 */
export class QualitySettings {
  #storage;
  #detected;
  #reducedMotion;
  #preference;
  #autoTier;
  #profile;
  #version = 0;
  #events = new EventBus();

  /**
   * @param {{ storage: import('../storage/SafeStorage.js').SafeStorage, detectTier: () => string, reducedMotion?: boolean }} deps
   */
  constructor({ storage, detectTier, reducedMotion = false }) {
    this.#storage = storage;
    const detected = detectTier();
    this.#detected = isQualityTier(detected) ? detected : 'normal';
    this.#reducedMotion = reducedMotion;
    const stored = storage.get(STORAGE_KEY, AUTO);
    this.#preference = stored === AUTO || isQualityTier(stored) ? stored : AUTO;
    this.#autoTier = this.#detected;
    this.#profile = this.#resolveProfile();
  }

  /** `auto` vagy a kézzel választott szint. */
  get preference() {
    return this.#preference;
  }

  /** A kártya alapján becsült szint (tájékoztató). */
  get detectedTier() {
    return this.#detected;
  }

  /** A ténylegesen érvényes szint. */
  get tier() {
    return this.#preference === AUTO ? this.#autoTier : this.#preference;
  }

  get reducedMotion() {
    return this.#reducedMotion;
  }

  /** Az érvényes profil, a csökkentett mozgás figyelembevételével (változásig ugyanaz a példány). */
  get profile() {
    return this.#profile;
  }

  /** Minden változáskor nő — külső tárolók (pl. React) pillanatkép-azonosítója. */
  get version() {
    return this.#version;
  }

  #resolveProfile() {
    const base = qualityProfile(this.tier);
    return this.#reducedMotion ? withReducedMotion(base) : base;
  }

  /** @param {'auto'|'ultra'|'normal'|'eco'} preference */
  setPreference(preference) {
    if (preference !== AUTO && !isQualityTier(preference)) return;
    if (preference === this.#preference) return;
    const before = this.tier;
    this.#preference = preference;
    if (preference === AUTO) this.#autoTier = this.#detected;
    this.#storage.set(STORAGE_KEY, preference);
    this.#publish(before, 'preference');
  }

  setReducedMotion(reduced) {
    if (reduced === this.#reducedMotion) return;
    this.#reducedMotion = reduced;
    this.#publish(this.tier, 'motion');
  }

  /**
   * A jelenet jelzi, hogy tartósan nem tartja a képkockasebességet.
   * Csak `auto` módban lép vissza; igazat ad, ha változott a szint.
   */
  reportSustainedSlowness() {
    if (this.#preference !== AUTO) return false;
    const next = lowerTier(this.#autoTier);
    if (next === this.#autoTier) return false;
    const before = this.tier;
    this.#autoTier = next;
    this.#publish(before, 'slowness');
    return true;
  }

  /** @param {(change: { profile, tier, preference, reason }) => void} handler */
  subscribe(handler) {
    return this.#events.subscribe('change', handler);
  }

  #publish(previousTier, reason) {
    this.#profile = this.#resolveProfile();
    this.#version += 1;
    this.#events.publish('change', {
      profile: this.profile,
      tier: this.tier,
      previousTier,
      preference: this.#preference,
      reason,
    });
  }
}
