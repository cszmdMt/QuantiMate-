import { SafeStorage } from '../storage/SafeStorage.js';

export const TOUR_STORAGE_KEY = 'qm.tour.done';

/**
 * Az első indításos bemutató állapotgépe (tiszta JS, Observer).
 *
 * Állapotok: 'idle' → 'running' → 'done'. A lépésből lépésbe haladás, a
 * visszalépés és a kihagyás itt dől el; a felület csak megjeleníti. A „kész”
 * jelző tartós (SafeStorage), így a bemutató csak egyszer indul magától —
 * de bármikor újraindítható.
 */
export class TourController {
  #listeners = new Set();
  #state = 'idle';
  #index = 0;
  #steps;
  #storage;
  #isAvailable;

  /**
   * @param {{ id: string }[]} steps
   * @param {{ storage?: SafeStorage, isAvailable?: (step: object) => boolean }} [options]
   *   `isAvailable`: a lépés megjeleníthető-e (pl. létezik-e a célelem); a nem elérhető lépés kimarad
   */
  constructor(steps, { storage = new SafeStorage(), isAvailable = () => true } = {}) {
    if (!steps.length) throw new RangeError('A bemutatóhoz legalább egy lépés kell.');
    this.#steps = steps;
    this.#storage = storage;
    this.#isAvailable = isAvailable;
  }

  get state() {
    return this.#state;
  }

  get index() {
    return this.#index;
  }

  get step() {
    return this.#state === 'running' ? this.#steps[this.#index] : null;
  }

  get total() {
    return this.#steps.length;
  }

  get completed() {
    return this.#storage.getFlag(TOUR_STORAGE_KEY);
  }

  /** Magától csak akkor indul, ha még nem fejezték be / nem hagyták ki. */
  autoStart() {
    if (this.completed || this.#state === 'running') return false;
    return this.start();
  }

  start() {
    const first = this.#seek(0, 1);
    if (first < 0) return false;
    this.#state = 'running';
    this.#index = first;
    this.#emit();
    return true;
  }

  next() {
    if (this.#state !== 'running') return;
    const following = this.#seek(this.#index + 1, 1);
    if (following < 0) this.finish();
    else this.#go(following);
  }

  back() {
    if (this.#state !== 'running') return;
    const previous = this.#seek(this.#index - 1, -1);
    if (previous >= 0) this.#go(previous);
  }

  /** Kihagyás és befejezés ugyanaz: a bemutató többet nem indul magától. */
  finish() {
    if (this.#state !== 'running') return;
    this.#state = 'done';
    this.#storage.setFlag(TOUR_STORAGE_KEY, true);
    this.#emit();
  }

  get isFirst() {
    return this.#seek(this.#index - 1, -1) < 0;
  }

  get isLast() {
    return this.#seek(this.#index + 1, 1) < 0;
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #go(index) {
    this.#index = index;
    this.#emit();
  }

  /** Az első elérhető lépés `from`-tól `direction` irányban, vagy -1. */
  #seek(from, direction) {
    for (let i = from; i >= 0 && i < this.#steps.length; i += direction) {
      if (this.#isAvailable(this.#steps[i])) return i;
    }
    return -1;
  }

  #emit() {
    for (const listener of this.#listeners) listener();
  }
}
