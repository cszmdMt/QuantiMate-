import { Easing, damp } from '../../../core/motion/Easing.js';
import { Timeline } from '../../../core/motion/Timeline.js';

/**
 * A warp-effekt állapotgépe (three.js nélkül, tesztelhető): ugrás-impulzusokat
 * indít idővonalakkal, és képkockánként előállítja az utófeldolgozás állapotát.
 *
 * - `jump`: rövid, fel-le ívelő elmosás + színszétválás egy képernyőpont felé;
 *   egyszerre több is futhat, ilyenkor a legerősebb számít.
 * - `grain`: tartós filmszemcse (a minőségi szint és a hangulat adja), lassan követi a célt.
 * - Ha a minőségi szint tiltja a warpot, az ugrások azonnal lefutnak, hatás nélkül.
 */
export class WarpDirector {
  #jumps = [];
  #enabled = true;
  #grain = 0;
  #grainTarget = 0;
  #state = { strength: 0, aberration: 0, grain: 0, center: { x: 0.5, y: 0.5 } };

  setEnabled(enabled) {
    this.#enabled = Boolean(enabled);
    if (!this.#enabled) this.#jumps.length = 0;
  }

  get enabled() {
    return this.#enabled;
  }

  /** A tartós szemcse célértéke (0..1). */
  setGrain(level) {
    this.#grainTarget = Math.max(0, Math.min(1, level));
  }

  /**
   * Ugrás-impulzus.
   * @param {{ peak?: number, duration?: number, aberration?: number, center?: {x:number, y:number} }} [options]
   *   `center`: normalizált képernyőpont (0..1, bal alsó sarokból); alapból a közép
   * @returns {Promise<void>} az impulzus végén teljesül
   */
  jump({ peak = 1, duration = 1.1, aberration = 1, center = { x: 0.5, y: 0.5 } } = {}) {
    if (!this.#enabled) return Promise.resolve();
    const jump = { strength: 0, aberration: 0, center: { ...center } };
    const timeline = new Timeline().track(
      0,
      duration,
      (p) => {
        const envelope = Easing.pulse(p);
        jump.strength = peak * envelope;
        jump.aberration = aberration * envelope;
      },
      { easing: Easing.linear },
    );
    jump.timeline = timeline;
    this.#jumps.push(jump);
    return new Promise((resolve) => timeline.onFinish(resolve));
  }

  /** @returns {{ strength: number, aberration: number, grain: number, center: {x:number, y:number} }} */
  update(dt) {
    let strongest = null;
    for (const jump of this.#jumps) {
      jump.timeline.advance(dt);
      if (!strongest || jump.strength > strongest.strength) strongest = jump;
    }
    this.#jumps = this.#jumps.filter((jump) => !jump.timeline.finished);
    this.#grain = damp(this.#grain, this.#grainTarget, 2.5, dt);

    const state = this.#state;
    state.strength = strongest?.strength ?? 0;
    state.aberration = strongest?.aberration ?? 0;
    if (strongest) {
      state.center.x = strongest.center.x;
      state.center.y = strongest.center.y;
    }
    state.grain = this.#grain < 0.001 ? 0 : this.#grain;
    return state;
  }

  get active() {
    return this.#jumps.length > 0;
  }
}
