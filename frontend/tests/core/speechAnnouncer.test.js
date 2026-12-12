import { describe, expect, it, vi } from 'vitest';
import { SpeechAnnouncer } from '../../src/core/sound/SpeechAnnouncer.js';
import { SoundEngine } from '../../src/core/sound/SoundEngine.js';
import { SafeStorage } from '../../src/core/storage/SafeStorage.js';

class FakeUtterance {
  constructor(text) {
    this.text = text;
  }
}

const fakeSynth = (voices = []) => ({ speak: vi.fn(), cancel: vi.fn(), getVoices: () => voices });

describe('felolvasó', () => {
  it('beszédszintézis nélkül csendben marad', () => {
    const announcer = new SpeechAnnouncer({ synth: null, Utterance: null });
    expect(announcer.supported).toBe(false);
    expect(announcer.speak('szia')).toBe(false);
    announcer.cancel();
  });

  it('magyar hangot választ, és a hangerőt 0…1 közé szorítja', () => {
    const hu = { name: 'Noémi', lang: 'hu-HU' };
    const synth = fakeSynth([{ name: 'Jenny', lang: 'en-US' }, hu]);
    const announcer = new SpeechAnnouncer({ synth, Utterance: FakeUtterance });
    expect(announcer.speak('  Turbulens piac.  ', { volume: 3 })).toBe(true);
    const utterance = synth.speak.mock.calls[0][0];
    expect(utterance.text).toBe('Turbulens piac.');
    expect(utterance.lang).toBe('hu-HU');
    expect(utterance.voice).toBe(hu);
    expect(utterance.volume).toBe(1);
  });

  it('magyar hang híján a böngésző alapértelmezett hangjára bízza, üres szöveget nem olvas', () => {
    const synth = fakeSynth([{ name: 'Jenny', lang: 'en-US' }]);
    const announcer = new SpeechAnnouncer({ synth, Utterance: FakeUtterance });
    expect(announcer.voice()).toBeNull();
    expect(announcer.speak('   ')).toBe(false);
    expect(announcer.speak('Szöveg')).toBe(true);
    expect(synth.speak.mock.calls[0][0].voice).toBeUndefined();
  });
});

describe('felolvasás a hangmotorban', () => {
  const engineWith = (announcer) => new SoundEngine({ storage: new SafeStorage(null), createContext: () => null, announcer });

  it('csak bekapcsolt motornál és felolvasás-csoportnál szól, a közös hangerővel', () => {
    const announcer = { supported: true, speak: vi.fn(() => true), cancel: vi.fn() };
    const engine = engineWith(announcer);
    expect(engine.isCategoryEnabled('voice')).toBe(false);
    expect(engine.announce('x')).toBe(false);
    engine.setEnabled(true);
    expect(engine.announce('x')).toBe(false);
    engine.setCategoryEnabled('voice', true);
    engine.setVolume(0.4);
    expect(engine.announce('Turbulens piac.')).toBe(true);
    expect(announcer.speak).toHaveBeenCalledWith('Turbulens piac.', { volume: 0.4 });
  });

  it('kikapcsoláskor elhallgattatja a felolvasást', () => {
    const announcer = { supported: true, speak: vi.fn(), cancel: vi.fn() };
    const engine = engineWith(announcer);
    engine.setEnabled(true);
    engine.setCategoryEnabled('voice', true);
    engine.setCategoryEnabled('voice', false);
    expect(announcer.cancel).toHaveBeenCalledTimes(1);
    engine.setEnabled(false);
    expect(announcer.cancel).toHaveBeenCalledTimes(2);
  });

  it('a felolvasás csoportja csak beszédszintézissel elérhető', () => {
    expect(engineWith({ supported: false, speak: vi.fn(), cancel: vi.fn() }).isCategoryAvailable('voice')).toBe(false);
    expect(engineWith({ supported: true, speak: vi.fn(), cancel: vi.fn() }).isCategoryAvailable('voice')).toBe(true);
    expect(engineWith({ supported: false, speak: vi.fn(), cancel: vi.fn() }).isCategoryAvailable('ui')).toBe(true);
  });
});
