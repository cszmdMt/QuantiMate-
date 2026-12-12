import { describe, expect, it, vi } from 'vitest';
import { Easing } from '../../src/core/motion/Easing.js';
import { Timeline } from '../../src/core/motion/Timeline.js';

describe('Timeline', () => {
  it('a sáv a saját szakaszán halad, előtte nem hívódik, utána 1-en áll meg', () => {
    const values = [];
    const timeline = new Timeline().track(1, 2, (p) => values.push(p), { easing: Easing.linear });
    timeline.seek(0.5);
    expect(values).toEqual([]);
    timeline.seek(2);
    timeline.seek(5);
    timeline.seek(6);
    expect(values).toEqual([0.5, 1]);
  });

  it('a jelek sorrendben, egyszer futnak le, akkor is, ha egy lépés többet átugrik', () => {
    const order = [];
    const timeline = new Timeline()
      .cue(0.8, () => order.push('b'))
      .cue(0.2, () => order.push('a'))
      .cue(3, () => order.push('c'));
    timeline.advance(1);
    timeline.advance(1);
    expect(order).toEqual(['a', 'b']);
    timeline.advance(5);
    expect(order).toEqual(['a', 'b', 'c']);
  });

  it('a hossz az utolsó sáv vége vagy jel; a végén egyszer jelez', () => {
    const finish = vi.fn();
    const timeline = new Timeline().track(0, 1.5, () => {}).cue(2, () => {}).onFinish(finish);
    expect(timeline.duration).toBe(2);
    timeline.advance(1.9);
    expect(finish).not.toHaveBeenCalled();
    timeline.advance(0.2);
    timeline.advance(1);
    expect(finish).toHaveBeenCalledTimes(1);
    expect(timeline.finished).toBe(true);
  });

  it('az idő nem megy visszafelé, a complete a végére ugrik', () => {
    const update = vi.fn();
    const timeline = new Timeline().track(0, 1, update, { easing: Easing.linear });
    timeline.seek(0.5).seek(0.2);
    expect(timeline.time).toBe(0.5);
    timeline.complete();
    expect(update).toHaveBeenLastCalledWith(1);
  });

  it('nulla hosszú sáv azonnal 1-et kap', () => {
    const update = vi.fn();
    new Timeline().track(0, 0, update).seek(0);
    expect(update).toHaveBeenCalledWith(1);
  });

  it('lefutott idővonalra feliratkozó azonnal értesül', () => {
    const finish = vi.fn();
    new Timeline().track(0, 1, () => {}).complete().onFinish(finish);
    expect(finish).toHaveBeenCalledTimes(1);
  });
});
