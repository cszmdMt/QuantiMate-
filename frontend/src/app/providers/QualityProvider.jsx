import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { classifyGpu, readGpuInfo } from '../../core/quality/GpuClassifier.js';
import { QualitySettings } from '../../core/quality/QualitySettings.js';
import { SafeStorage } from '../../core/storage/SafeStorage.js';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.(REDUCED_MOTION_QUERY).matches === true;
}

/** Egyetlen beállítás-példány az egész alkalmazásnak (a kártya becslése egyszer fut). */
function createSettings() {
  return new QualitySettings({
    storage: new SafeStorage(),
    detectTier: () => classifyGpu(readGpuInfo()),
    reducedMotion: prefersReducedMotion(),
  });
}

const QualityContext = createContext(null);

/**
 * A látványminőség a React-fa számára. A profil minden változáskor a
 * gyökérelem `data-quality` / `data-motion` attribútumába is bekerül, így a
 * CSS-ben is szintenként kapcsolhatók az effektek.
 */
export function QualityProvider({ children }) {
  const [settings] = useState(createSettings);
  const version = useSyncExternalStore(
    (notify) => settings.subscribe(notify),
    () => settings.version,
  );
  const snapshot = settings.profile;

  useEffect(() => {
    const media = window.matchMedia?.(REDUCED_MOTION_QUERY);
    if (!media) return undefined;
    const update = () => settings.setReducedMotion(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.quality = snapshot.tier;
    root.dataset.motion = settings.reducedMotion ? 'reduced' : 'full';
    root.dataset.pointerFx = snapshot.pointerEffects ? 'on' : 'off';
  }, [snapshot, settings, version]);

  const value = useMemo(
    () => ({
      settings,
      profile: snapshot,
      tier: snapshot.tier,
      preference: settings.preference,
      reducedMotion: settings.reducedMotion,
      setPreference: (preference) => settings.setPreference(preference),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a verzió jelzi a beállítás bármely változását
    [settings, version],
  );
  return <QualityContext.Provider value={value}>{children}</QualityContext.Provider>;
}

/** @returns {{ settings: QualitySettings, profile: object, tier: string, preference: string, reducedMotion: boolean, setPreference: (p: string) => void }} */
export function useQuality() {
  const value = useContext(QualityContext);
  if (!value) throw new Error('useQuality: hiányzik a QualityProvider');
  return value;
}
