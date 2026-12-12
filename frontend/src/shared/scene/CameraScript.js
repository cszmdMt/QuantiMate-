import { Timeline } from '../../core/motion/Timeline.js';

/**
 * Kameraforgatókönyv (a `Timeline` fölött): jelenetek (shot-ok) sorozata,
 * mindegyik egy háttér-fürthöz repül és feliratot mutat. A forgatókönyv nem
 * ismeri a jelenetet: egy „rendezőnek” adja ki a parancsokat (Command minta),
 * így tesztelhető és bármilyen felületre köthető.
 *
 * Rendező-interfész:
 *  - travelTo(clusterId)  — repülés a fürthöz
 *  - caption(shot, index) — a felirat megjelenítése
 *  - end()                — a forgatókönyv vége (visszaállás)
 */
export class CameraScript {
  /**
   * @param {{ cluster: string, caption: string, hold?: number, tone?: string }[]} shots
   * @param {{ travelSeconds?: number, captionDelay?: number, defaultHold?: number }} [options]
   */
  constructor(shots, { travelSeconds = 1.6, captionDelay = 0.7, defaultHold = 3.2 } = {}) {
    if (!shots.length) throw new RangeError('A forgatókönyvhöz legalább egy jelenet kell.');
    this.shots = shots.map((shot) => Object.freeze({ ...shot, hold: shot.hold ?? defaultHold }));
    this.travelSeconds = travelSeconds;
    this.captionDelay = captionDelay;
  }

  /** A jelenetek kezdőidőpontjai (másodperc). */
  get starts() {
    let at = 0;
    return this.shots.map((shot) => {
      const start = at;
      at += this.travelSeconds + shot.hold;
      return start;
    });
  }

  get duration() {
    return this.shots.reduce((sum, shot) => sum + this.travelSeconds + shot.hold, 0);
  }

  /**
   * @param {{ travelTo: (id: string) => void, caption: (shot: object, index: number) => void, end: () => void }} director
   * @returns {Timeline}
   */
  compile(director) {
    const timeline = new Timeline();
    const starts = this.starts;
    this.shots.forEach((shot, index) => {
      // Ugyanannál a fürtnél maradva nincs újabb repülés, csak új felirat.
      const previous = this.shots[index - 1];
      if (!previous || previous.cluster !== shot.cluster) timeline.cue(starts[index], () => director.travelTo(shot.cluster));
      timeline.cue(starts[index] + (index === 0 ? this.captionDelay : Math.min(this.captionDelay, this.travelSeconds)), () => director.caption(shot, index));
    });
    timeline.cue(this.duration, () => director.end());
    return timeline;
  }
}
