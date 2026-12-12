import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CUES } from '../../src/core/sound/SoundCues.js';
import {
  DEFAULT_VOLUME,
  SOUND_CATEGORIES,
  SOUND_STORAGE_KEY,
  SoundEngine,
  categoryStorageKey,
} from '../../src/core/sound/SoundEngine.js';
import { SafeStorage } from '../../src/core/storage/SafeStorage.js';

/** Minimális WebAudio-utánzat: rögzíti a létrehozott csomópontokat. */
function fakeContext() {
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  const node = (kind) => {
    const n = { kind, connect: vi.fn((target) => target), start: vi.fn(), stop: vi.fn(), frequency: param(), gain: param(), Q: param() };
    ctx.nodes.push(n);
    return n;
  };
  const ctx = {
    nodes: [],
    currentTime: 0,
    sampleRate: 8000,
    state: 'running',
    destination: { kind: 'destination' },
    createOscillator: () => node('osc'),
    createGain: () => node('gain'),
    createBiquadFilter: () => node('filter'),
    createBufferSource: () => node('source'),
    createBuffer: (channels, length) => ({ getChannelData: () => new Float32Array(length) }),
    resume: vi.fn(),
    suspend: vi.fn(),
  };
  return ctx;
}

const memory = () => new SafeStorage(null);

describe('hangmotor', () => {
  it('alapból ki van kapcsolva, és ilyenkor AudioContextet sem hoz létre', () => {
    const createContext = vi.fn(fakeContext);
    const engine = new SoundEngine({ storage: memory(), createContext });
    expect(engine.enabled).toBe(false);
    expect(engine.play('tick')).toBe(false);
    expect(createContext).not.toHaveBeenCalled();
  });

  it('bekapcsolva szól, a beállítás tartós, és értesít', () => {
    const storage = memory();
    const engine = new SoundEngine({ storage, createContext: fakeContext });
    const listener = vi.fn();
    engine.subscribe(listener);
    engine.setEnabled(true);
    expect(listener).toHaveBeenCalledOnce();
    expect(storage.getFlag(SOUND_STORAGE_KEY)).toBe(true);
    expect(new SoundEngine({ storage, createContext: fakeContext }).enabled).toBe(true);
  });

  it('az azonos hangot fojtja, az ismeretlent elhagyja', () => {
    const ctx = fakeContext();
    const engine = new SoundEngine({ storage: memory(), createContext: () => ctx });
    engine.setEnabled(true);
    expect(engine.play('alert')).toBe(true);
    expect(engine.play('alert')).toBe(false);
    ctx.currentTime = 2;
    expect(engine.play('alert')).toBe(true);
    expect(engine.play('nincs-ilyen')).toBe(false);
  });

  it('WebAudio nélkül csendben marad', () => {
    const engine = new SoundEngine({ storage: memory(), createContext: () => null });
    engine.setEnabled(true);
    expect(engine.play('tick')).toBe(false);
  });

  it('a hangerő 0…1 közé szorul, tartós, és a kimenetre is hat', () => {
    const storage = memory();
    const ctx = fakeContext();
    const engine = new SoundEngine({ storage, createContext: () => ctx });
    expect(engine.volume).toBe(DEFAULT_VOLUME);
    engine.setEnabled(true);
    const master = ctx.nodes.find((n) => n.connect.mock.calls.some(([target]) => target === ctx.destination));
    expect(master.gain.value).toBe(DEFAULT_VOLUME);
    master.gain.setTargetAtTime = vi.fn();
    engine.setVolume(2);
    expect(engine.volume).toBe(1);
    expect(master.gain.setTargetAtTime).toHaveBeenCalledWith(1, 0, expect.any(Number));
    engine.setVolume(-1);
    expect(engine.volume).toBe(0);
    engine.setVolume(0.3);
    expect(new SoundEngine({ storage, createContext: fakeContext }).volume).toBe(0.3);
    expect(new SoundEngine({ storage: memory(), createContext: fakeContext }).volume).toBe(DEFAULT_VOLUME);
  });

  it('a kikapcsolt csoport hangjai nem szólnak, a többié igen', () => {
    const storage = memory();
    const engine = new SoundEngine({ storage, createContext: fakeContext });
    engine.setEnabled(true);
    engine.setCategoryEnabled('alert', false);
    expect(engine.play('alert')).toBe(false);
    expect(engine.play('forecast')).toBe(false);
    expect(engine.play('tick')).toBe(true);
    expect(storage.getFlag(categoryStorageKey('alert'), true)).toBe(false);
    engine.setCategoryEnabled('nincs-ilyen', true);
    expect(engine.isCategoryEnabled('nincs-ilyen')).toBe(false);
  });

  it('a pillanatkép csak változáskor cserélődik', () => {
    const engine = new SoundEngine({ storage: memory(), createContext: fakeContext });
    const first = engine.snapshot;
    expect(engine.snapshot).toBe(first);
    engine.setCategoryEnabled('ui', false);
    expect(engine.snapshot).not.toBe(first);
    expect(engine.snapshot.categories.ui).toBe(false);
  });

  it('a háttér-ambient csak bekapcsolt motornál, csoportnál és ismert hangulatnál szól', () => {
    const drones = [];
    const createAmbient = vi.fn(() => {
      const drone = { running: false, start: vi.fn(() => (drone.running = true)), stop: vi.fn(() => (drone.running = false)), setMood: vi.fn() };
      drones.push(drone);
      return drone;
    });
    const engine = new SoundEngine({ storage: memory(), createContext: fakeContext, createAmbient });
    expect(engine.isCategoryEnabled('ambient')).toBe(false);
    engine.setMood({ unrest: 0.2 });
    engine.setEnabled(true);
    expect(createAmbient).not.toHaveBeenCalled();

    engine.setCategoryEnabled('ambient', true);
    expect(engine.ambientRunning).toBe(true);
    expect(drones[0].start).toHaveBeenCalledWith({ unrest: 0.2 });

    engine.setMood({ unrest: 0.9 });
    expect(drones[0].setMood).toHaveBeenCalledWith({ unrest: 0.9 });

    engine.setEnabled(false);
    expect(drones[0].stop).toHaveBeenCalled();
    expect(engine.ambientRunning).toBe(false);

    engine.setEnabled(true);
    expect(createAmbient).toHaveBeenCalledTimes(2);
    expect(drones[1].start).toHaveBeenCalledWith({ unrest: 0.9 });
    engine.setCategoryEnabled('ambient', false);
    expect(drones[1].stop).toHaveBeenCalled();
  });

  it('hangulat nélkül nem indítja az ambientet; interakcióra folytatja a felfüggesztett hangot', () => {
    const ctx = fakeContext();
    const createAmbient = vi.fn();
    const engine = new SoundEngine({ storage: memory(), createContext: () => ctx, createAmbient });
    engine.setEnabled(true);
    engine.setCategoryEnabled('ambient', true);
    expect(createAmbient).not.toHaveBeenCalled();
    ctx.state = 'suspended';
    engine.unlock();
    expect(ctx.resume).toHaveBeenCalled();
  });

  it('minden hangjel ismert csoportba tartozik', () => {
    for (const [name, cue] of Object.entries(DEFAULT_CUES)) expect(Object.keys(SOUND_CATEGORIES), name).toContain(cue.category);
  });

  it('minden hangjel a közös kimenetre köt és elindítja a forrásait', () => {
    for (const [name, cue] of Object.entries(DEFAULT_CUES)) {
      const ctx = fakeContext();
      const output = { kind: 'master' };
      cue.schedule(ctx, output, 0);
      const sources = ctx.nodes.filter((n) => n.kind === 'osc' || n.kind === 'source');
      expect(sources.length, name).toBeGreaterThan(0);
      for (const source of sources) expect(source.start, name).toHaveBeenCalled();
      expect(ctx.nodes.some((n) => n.connect.mock.calls.some(([target]) => target === output)), name).toBe(true);
    }
  });
});
