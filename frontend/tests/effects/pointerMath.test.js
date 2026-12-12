import { describe, expect, it } from 'vitest';
import { isTiltable, magneticOffset, tiltFor } from '../../src/shared/effects/pointerMath.js';

describe('tiltFor', () => {
  it('középen nincs döntés, a sarkokban a maximum', () => {
    expect(tiltFor(100, 50, 200, 100)).toEqual({ rotateX: 0, rotateY: 0 });
    expect(tiltFor(200, 0, 200, 100, 3)).toEqual({ rotateX: 3, rotateY: 3 });
    expect(tiltFor(0, 100, 200, 100, 3)).toEqual({ rotateX: -3, rotateY: -3 });
  });

  it('a kártyán kívüli kurzornál is a maximumnál áll meg', () => {
    expect(tiltFor(900, 50, 200, 100, 2)).toEqual({ rotateX: 0, rotateY: 2 });
  });

  it('nulla méretű elemnél nincs döntés', () => {
    expect(tiltFor(5, 5, 0, 100)).toEqual({ rotateX: 0, rotateY: 0 });
  });
});

describe('magneticOffset', () => {
  it('a hatósugáron kívül és pontosan középen nincs elmozdulás', () => {
    expect(magneticOffset(100, 0, 80)).toEqual({ x: 0, y: 0 });
    expect(magneticOffset(0, 0, 80)).toEqual({ x: 0, y: 0 });
  });

  it('a kurzor irányába mozdul, legfeljebb a megadott mértékben', () => {
    const near = magneticOffset(10, 0, 80, 5);
    expect(near.x).toBeGreaterThan(0);
    expect(near.y).toBe(0);
    expect(Math.hypot(near.x, near.y)).toBeLessThanOrEqual(5);
    const far = magneticOffset(70, 0, 80, 5);
    expect(far.x).toBeLessThan(near.x);
  });

  it('átlós irányban is a kurzor felé húz', () => {
    const offset = magneticOffset(-20, 20, 80, 5);
    expect(offset.x).toBeLessThan(0);
    expect(offset.y).toBeGreaterThan(0);
  });
});

describe('isTiltable', () => {
  it('csak a kisebb kártyák dőlnek', () => {
    expect(isTiltable(300)).toBe(true);
    expect(isTiltable(900)).toBe(false);
    expect(isTiltable(0)).toBe(false);
  });
});
