import { useEffect, useRef } from 'react';

/**
 * Feliratkozás a 3D jelenet egy eseményére. A kezelő mindig a legutóbbi
 * renderelés változata, a feliratkozás mégis csak a jelenettel együtt változik.
 */
export function useSceneEvent(scene, type, handler) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!scene) return undefined;
    return scene.on(type, (payload) => handlerRef.current(payload));
  }, [scene, type]);
}
