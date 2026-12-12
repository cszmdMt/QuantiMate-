import { useSyncExternalStore } from 'react';
import { SOUND_CATEGORIES, SoundEngine } from '../../core/sound/SoundEngine.js';

/** Az alkalmazás egyetlen hangmotorja (alapból kikapcsolva). */
export const soundEngine = new SoundEngine();

// A böngésző a hangot csak felhasználói interakció után engedi: az első
// kattintás/billentyű folytatja a betöltéskor felfüggesztett hangkörnyezetet.
if (typeof window !== 'undefined') {
  const unlock = () => soundEngine.unlock();
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
}

/** Hangjel lejátszása bárhonnan; kikapcsolt hangnál nem tesz semmit. */
export const playSound = (name) => soundEngine.play(name);

/** Rövid szöveg felolvasása; kikapcsolt hangnál vagy felolvasásnál nem tesz semmit. */
export const announce = (text) => soundEngine.announce(text);

const subscribe = (listener) => soundEngine.subscribe(listener);
const getSnapshot = () => soundEngine.snapshot;

/**
 * A hangbeállítások állapota és műveletei React-komponenseknek.
 * @returns {{ enabled: boolean, volume: number, categories: Record<string, boolean>, supported: boolean,
 *   available: (id: string) => boolean,
 *   setEnabled: (on: boolean) => void, setVolume: (value: number) => void, setCategory: (id: string, on: boolean) => void }}
 */
export function useSound() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return {
    ...snapshot,
    supported: SoundEngine.supported,
    available: (id) => soundEngine.isCategoryAvailable(id),
    setEnabled: (on) => soundEngine.setEnabled(on),
    setVolume: (value) => soundEngine.setVolume(value),
    setCategory: (id, on) => soundEngine.setCategoryEnabled(id, on),
  };
}

export { SOUND_CATEGORIES };
