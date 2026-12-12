import { describe, expect, it, vi } from 'vitest';
import { SafeStorage } from '../../src/core/storage/SafeStorage.js';
import { TOUR_STORAGE_KEY, TourController } from '../../src/core/tour/TourController.js';

const steps = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
const memory = () => new SafeStorage(null);

describe('első indításos bemutató', () => {
  it('lépésenként halad előre és vissza, a végén kész', () => {
    const tour = new TourController(steps, { storage: memory() });
    expect(tour.autoStart()).toBe(true);
    expect(tour.step.id).toBe('a');
    expect(tour.isFirst).toBe(true);
    tour.next();
    tour.next();
    expect(tour.step.id).toBe('c');
    expect(tour.isLast).toBe(true);
    tour.back();
    expect(tour.step.id).toBe('b');
    tour.next();
    tour.next();
    expect(tour.state).toBe('done');
    expect(tour.step).toBeNull();
  });

  it('a befejezés tartós: magától többé nem indul, de újraindítható', () => {
    const storage = memory();
    const tour = new TourController(steps, { storage });
    tour.start();
    tour.finish();
    expect(storage.getFlag(TOUR_STORAGE_KEY)).toBe(true);
    const again = new TourController(steps, { storage });
    expect(again.autoStart()).toBe(false);
    expect(again.start()).toBe(true);
  });

  it('a nem elérhető lépések kimaradnak', () => {
    const tour = new TourController(steps, { storage: memory(), isAvailable: (step) => step.id !== 'b' });
    tour.start();
    tour.next();
    expect(tour.step.id).toBe('c');
    tour.back();
    expect(tour.step.id).toBe('a');
  });

  it('ha egy lépés sem elérhető, el sem indul', () => {
    const tour = new TourController(steps, { storage: memory(), isAvailable: () => false });
    expect(tour.start()).toBe(false);
    expect(tour.state).toBe('idle');
  });

  it('értesíti a feliratkozókat, és üres lépéslistával nem jön létre', () => {
    const tour = new TourController(steps, { storage: memory() });
    const listener = vi.fn();
    tour.subscribe(listener);
    tour.start();
    tour.next();
    tour.finish();
    expect(listener).toHaveBeenCalledTimes(3);
    expect(() => new TourController([])).toThrow(RangeError);
  });
});
