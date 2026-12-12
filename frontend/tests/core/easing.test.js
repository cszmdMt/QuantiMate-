import { describe, expect, it } from 'vitest';
import { Easing, damp, lerp, progressBetween } from '../../src/core/motion/Easing.js';

describe('mozgásívek', () => {
  it.each(Object.keys(Easing).filter((name) => name !== 'pulse'))('%s: 0-ból indul és 1-be ér, a tartományon kívül vág', (name) => {
    const ease = Easing[name];
    expect(ease(0)).toBeCloseTo(0, 6);
    expect(ease(1)).toBeCloseTo(1, 6);
    expect(ease(-3)).toBeCloseTo(0, 6);
    expect(ease(7)).toBeCloseTo(1, 6);
  });

  it('a monoton ívek nem csökkennek', () => {
    for (const name of ['linear', 'inQuad', 'outQuad', 'inOutCubic', 'outCubic', 'inCubic', 'outExpo', 'inExpo']) {
      let previous = -Infinity;
      for (let i = 0; i <= 50; i += 1) {
        const value = Easing[name](i / 50);
        expect(value).toBeGreaterThanOrEqual(previous - 1e-12);
        previous = value;
      }
    }
  });

  it('az impulzus fel és vissza: középen 1, a végeken 0', () => {
    expect(Easing.pulse(0)).toBeCloseTo(0);
    expect(Easing.pulse(0.5)).toBeCloseTo(1);
    expect(Easing.pulse(1)).toBeCloseTo(0);
  });

  it('a rugós ív túllendül, de 1-ben ér célba', () => {
    const peak = Math.max(...Array.from({ length: 100 }, (_, i) => Easing.outBack(i / 100)));
    expect(peak).toBeGreaterThan(1);
  });
});

describe('segédek', () => {
  it('lerp és progressBetween egymás inverzei', () => {
    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect(progressBetween(10, 20, 12.5)).toBe(0.25);
    expect(progressBetween(10, 20, 99)).toBe(1);
    expect(progressBetween(5, 5, 5)).toBe(1);
  });

  it('a csillapítás képkocka-független: két fél lépés = egy egész', () => {
    const whole = damp(0, 1, 3, 0.2);
    const halves = damp(damp(0, 1, 3, 0.1), 1, 3, 0.1);
    expect(halves).toBeCloseTo(whole, 10);
  });
});
