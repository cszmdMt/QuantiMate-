import { useEffect } from 'react';
import { useQuality } from '../../app/providers/QualityProvider.jsx';
import { MagneticController, PointerTracker, SurfaceLightController } from '../effects/PointerEffects.js';
import '../effects/PointerEffects.css';

/**
 * A mutatókövető felületi effektek (fényfolt, szélfény, döntés, mágneses gombok)
 * élettartama: csak akkor figyel, ha a minőségi profil engedi őket.
 */
export function usePointerEffects() {
  const { profile } = useQuality();
  const enabled = profile.pointerEffects;

  useEffect(() => {
    if (!enabled) return undefined;
    const tracker = new PointerTracker(document);
    const stops = [new SurfaceLightController(), new MagneticController(document)].map((controller) => {
      const stop = tracker.subscribe(controller);
      return () => {
        controller.leave();
        stop();
      };
    });
    return () => stops.forEach((stop) => stop());
  }, [enabled]);
}
