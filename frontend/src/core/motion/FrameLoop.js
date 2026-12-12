/**
 * Közös képkocka-hurok a DOM-animációknak: egyetlen `requestAnimationFrame`
 * lánc fut, akárhány feliratkozó is van, és üresjáratban magától leáll.
 * A képkocka-ütemező beinjektálható (tesztben kézzel léptethető).
 */
export class FrameLoop {
  static #shared = null;

  #callbacks = new Set();
  #handle = null;
  #last = null;
  #request;
  #cancel;
  #now;

  constructor({
    request = (fn) => globalThis.requestAnimationFrame(fn),
    cancel = (handle) => globalThis.cancelAnimationFrame(handle),
    now = () => globalThis.performance.now(),
  } = {}) {
    this.#request = request;
    this.#cancel = cancel;
    this.#now = now;
  }

  /** Az alkalmazás közös példánya (Singleton). */
  static get shared() {
    FrameLoop.#shared ??= new FrameLoop();
    return FrameLoop.#shared;
  }

  get running() {
    return this.#handle !== null;
  }

  /**
   * Feliratkozás: `callback(dt)` minden képkockán (dt másodpercben, legfeljebb 0.1).
   * Ha a visszahívás `false`-t ad, automatikusan leiratkozik.
   * @returns {() => void} leiratkozás
   */
  add(callback) {
    this.#callbacks.add(callback);
    if (!this.running) {
      this.#last = this.#now();
      this.#handle = this.#request(this.#frame);
    }
    return () => this.remove(callback);
  }

  remove(callback) {
    this.#callbacks.delete(callback);
    if (this.#callbacks.size === 0 && this.running) {
      this.#cancel(this.#handle);
      this.#handle = null;
    }
  }

  #frame = () => {
    const now = this.#now();
    const dt = Math.min(0.1, Math.max(0, (now - this.#last) / 1000));
    this.#last = now;
    for (const callback of [...this.#callbacks]) {
      let keep;
      try {
        keep = callback(dt);
      } catch (error) {
        console.error('[FrameLoop] Hiba egy képkocka-kezelőben:', error);
        keep = false;
      }
      if (keep === false) this.#callbacks.delete(callback);
    }
    this.#handle = this.#callbacks.size > 0 ? this.#request(this.#frame) : null;
  };
}
