import { useSyncExternalStore } from 'react';
import { SoundEngine } from '../../core/sound/SoundEngine.js';

/** Az alkalmazás egyetlen hangmotorja (alapból kikapcsolva). */
export const soundEngine = new SoundEngine();

/** Hangjel lejátszása bárhonnan; kikapcsolt hangnál nem tesz semmit. */
export const playSound = (name) => soundEngine.play(name);

/** @returns {{ enabled: boolean, setEnabled: (on: boolean) => void, supported: boolean }} */
export function useSound() {
  const enabled = useSyncExternalStore(
    (listener) => soundEngine.subscribe(listener),
    () => soundEngine.enabled,
    () => false,
  );
  return { enabled, setEnabled: (on) => soundEngine.setEnabled(on), supported: SoundEngine.supported };
}
