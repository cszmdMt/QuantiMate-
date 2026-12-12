import { Easing, progressBetween } from './Easing.js';

/**
 * Időzített mozgássor (Composite + Command): sávokból (folyamatos animáció
 * egy időszakaszon) és jelekből (egyszeri parancs egy időpontban) áll.
 *
 * Az idővonal maga nem fut: a hívó lépteti (`advance(dt)`) vagy pozicionálja
 * (`seek(t)`). Így ugyanaz az osztály hajthatja a 3D kamerát, a DOM-effekteket,
 * és tesztben a valós idő nélkül is pontosan ellenőrizhető.
 */
export class Timeline {
  #tracks = [];
  #cues = [];
  #time = 0;
  #onFinish = [];
  #finished = false;

  /**
   * Folyamatos sáv: `onUpdate(p)` a [start, start + duration] szakaszon az
   * ív szerinti 0..1 haladással hívódik; a szakasz után egyszer még 1-gyel.
   * @param {number} start  másodperc
   * @param {number} duration másodperc
   * @param {(progress: number) => void} onUpdate
   * @param {{ easing?: (t: number) => number }} [options]
   */
  track(start, duration, onUpdate, { easing = Easing.inOutCubic } = {}) {
    this.#tracks.push({ start, duration: Math.max(0, duration), onUpdate, easing, done: false });
    return this;
  }

  /** Egyszeri jel a megadott időpontban (pl. hang, esemény, navigáció). */
  cue(at, command) {
    this.#cues.push({ at, command, fired: false });
    this.#cues.sort((a, b) => a.at - b.at);
    return this;
  }

  /** A teljes hossz másodpercben (az utolsó sáv vége vagy az utolsó jel). */
  get duration() {
    const trackEnd = Math.max(0, ...this.#tracks.map((track) => track.start + track.duration));
    const cueEnd = Math.max(0, ...this.#cues.map((cue) => cue.at));
    return Math.max(trackEnd, cueEnd);
  }

  get time() {
    return this.#time;
  }

  get finished() {
    return this.#finished;
  }

  /** Lefutáskor egyszer hívódik (a már lefutott idővonalnál azonnal). */
  onFinish(handler) {
    if (this.#finished) handler();
    else this.#onFinish.push(handler);
    return this;
  }

  advance(dt) {
    return this.seek(this.#time + Math.max(0, dt));
  }

  /** Előre ugrik a megadott időre; az átlépett jelek sorrendben lefutnak. */
  seek(time) {
    const target = Math.max(this.#time, time);
    this.#time = target;

    for (const track of this.#tracks) {
      if (track.done || target < track.start) continue;
      const raw = track.duration === 0 ? 1 : progressBetween(track.start, track.start + track.duration, target);
      track.onUpdate(track.easing(raw));
      if (raw >= 1) track.done = true;
    }

    for (const cue of this.#cues) {
      if (cue.fired || cue.at > target) continue;
      cue.fired = true;
      cue.command();
    }

    if (!this.#finished && target >= this.duration) {
      this.#finished = true;
      for (const handler of this.#onFinish.splice(0)) handler();
    }
    return this;
  }

  /** Azonnal a végére ugrik (pl. csökkentett mozgásnál vagy megszakításkor). */
  complete() {
    return this.seek(this.duration);
  }
}
