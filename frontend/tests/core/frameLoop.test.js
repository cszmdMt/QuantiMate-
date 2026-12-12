import { describe, expect, it, vi } from 'vitest';
import { FrameLoop } from '../../src/core/motion/FrameLoop.js';

function manualLoop() {
  let pending = null;
  let clock = 0;
  const loop = new FrameLoop({
    request: (fn) => {
      pending = fn;
      return 1;
    },
    cancel: () => {
      pending = null;
    },
    now: () => clock,
  });
  const step = (ms) => {
    clock += ms;
    const fn = pending;
    pending = null;
    fn?.();
  };
  return { loop, step, hasPending: () => pending !== null };
}

describe('FrameLoop', () => {
  it('egy lánc fut több feliratkozóval, dt másodpercben', () => {
    const { loop, step } = manualLoop();
    const a = vi.fn();
    const b = vi.fn();
    loop.add(a);
    loop.add(b);
    step(16);
    expect(a).toHaveBeenCalledWith(0.016);
    expect(b).toHaveBeenCalledWith(0.016);
  });

  it('üresjáratban leáll, új feliratkozóra újraindul', () => {
    const { loop, step, hasPending } = manualLoop();
    const stop = loop.add(() => {});
    expect(loop.running).toBe(true);
    stop();
    expect(loop.running).toBe(false);
    expect(hasPending()).toBe(false);
    loop.add(() => {});
    step(10);
    expect(loop.running).toBe(true);
  });

  it('a false-ot adó kezelő leiratkozik, a hibás kezelő kiesik, a többi fut tovább', () => {
    const { loop, step } = manualLoop();
    const once = vi.fn(() => false);
    const keeps = vi.fn();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    loop.add(once);
    loop.add(() => {
      throw new Error('x');
    });
    loop.add(keeps);
    step(16);
    step(16);
    expect(once).toHaveBeenCalledTimes(1);
    expect(keeps).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });

  it('a nagy szüneteket 0.1 s-ra vágja (háttérfül után sincs ugrás)', () => {
    const { loop, step } = manualLoop();
    const handler = vi.fn();
    loop.add(handler);
    step(5000);
    expect(handler).toHaveBeenCalledWith(0.1);
  });
});
