import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ShockwaveRings } from '../../src/shared/scene/ShockwaveRings.js';

describe('riasztási lökéshullám', () => {
  const camera = new THREE.PerspectiveCamera();

  it('egy kibocsátás több, késleltetett gyűrűt indít a forrásból', () => {
    const rings = new ShockwaveRings();
    rings.emit(new THREE.Vector3(5, 0, 0), { rings: 3 });
    expect(rings.group.children).toHaveLength(3);
    rings.update(0.01, camera);
    const [first, , last] = rings.group.children;
    expect(first.position.x).toBe(5);
    expect(first.material.opacity).toBeGreaterThan(0);
    expect(last.material.opacity).toBe(0); // a késleltetett gyűrű még nem látszik
  });

  it('a gyűrű tágul és halványul, majd felszabadul', () => {
    const rings = new ShockwaveRings();
    rings.emit(new THREE.Vector3(), { rings: 1 });
    rings.update(0.2, camera);
    const [mesh] = rings.group.children;
    const early = { scale: mesh.scale.x, opacity: mesh.material.opacity };
    rings.update(1, camera);
    expect(mesh.scale.x).toBeGreaterThan(early.scale);
    expect(mesh.material.opacity).toBeLessThan(early.opacity);
    rings.update(5, camera);
    expect(rings.active).toBe(false);
    expect(rings.group.children).toHaveLength(0);
  });
});
