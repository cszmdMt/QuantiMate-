import { describe, expect, it } from 'vitest';
import { SafeStorage } from '../../src/core/storage/SafeStorage.js';

class MapStorage {
  #map = new Map();
  getItem(key) {
    return this.#map.has(key) ? this.#map.get(key) : null;
  }
  setItem(key, value) {
    this.#map.set(key, value);
  }
}

const throwing = {
  getItem() {
    throw new Error('tiltott');
  },
  setItem() {
    throw new Error('tiltott');
  },
};

describe('SafeStorage', () => {
  it('a háttértárba ír és onnan olvas', () => {
    const backend = new MapStorage();
    const storage = new SafeStorage(backend);
    storage.set('a', 5);
    expect(backend.getItem('a')).toBe('5');
    expect(new SafeStorage(backend).get('a')).toBe('5');
  });

  it('hiányzó kulcsnál az alapértéket adja', () => {
    expect(new SafeStorage(new MapStorage()).get('nincs', 'alap')).toBe('alap');
  });

  it('tiltott tárolónál sem dob, a munkamenetre memóriában tárol', () => {
    const storage = new SafeStorage(throwing);
    expect(() => storage.set('k', 'v')).not.toThrow();
    expect(storage.get('k')).toBe('v');
  });

  it('háttértár nélkül is működik', () => {
    const storage = new SafeStorage(null);
    storage.setFlag('f', true);
    expect(storage.getFlag('f')).toBe(true);
    expect(storage.getFlag('g', true)).toBe(true);
  });
});
