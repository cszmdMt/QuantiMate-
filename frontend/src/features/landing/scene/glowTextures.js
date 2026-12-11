import * as THREE from 'three';

/**
 * Procedurálisan generált, nagy felbontású radiális fénytextúra
 * (külső képfájl nélkül). A `stops` elemei: [eltolás 0..1, CSS szín].
 */
export function createRadialGlowTexture(stops, size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Sötét obszidián háttér: középen #090e1a, a széleken #04060c. */
export function createBackgroundTexture(size = 1024) {
  return createRadialGlowTexture(
    [
      [0, '#0b1222'],
      [0.35, '#090e1a'],
      [1, '#04060c'],
    ],
    size,
  );
}
