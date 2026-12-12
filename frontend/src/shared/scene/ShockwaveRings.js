import * as THREE from 'three';
import { Easing } from '../../core/motion/Easing.js';

const LIFETIME = 2.2;
const MAX_RADIUS = 160;

/**
 * Riasztási lökéshullám: egy fürtből kiinduló, táguló és elhalványuló
 * fénygyűrűk (a kamera felé fordítva). Egyszerre több hullám is élhet;
 * a lejárt hullámok erőforrásai felszabadulnak.
 */
export class ShockwaveRings {
  constructor() {
    this.group = new THREE.Group();
    this.waves = [];
    this.geometry = new THREE.RingGeometry(0.92, 1, 96);
  }

  /**
   * @param {THREE.Vector3} origin a hullám középpontja (a szülő csoport koordinátáiban)
   * @param {{ color?: string, rings?: number }} [options]
   */
  emit(origin, { color = '#f43f5e', rings = 3 } = {}) {
    for (let i = 0; i < rings; i += 1) {
      const mesh = new THREE.Mesh(
        this.geometry,
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      mesh.position.copy(origin);
      this.group.add(mesh);
      this.waves.push({ mesh, age: -i * 0.22 });
    }
  }

  /** @param {number} dt @param {THREE.Camera} camera */
  update(dt, camera) {
    for (const wave of this.waves) {
      wave.age += dt;
      const t = Math.max(0, wave.age / LIFETIME);
      const radius = 1 + Easing.outCubic(Math.min(1, t)) * MAX_RADIUS;
      wave.mesh.scale.setScalar(radius);
      wave.mesh.quaternion.copy(camera.quaternion);
      wave.mesh.material.opacity = wave.age < 0 ? 0 : 0.85 * (1 - Math.min(1, t)) ** 1.5;
    }
    const done = this.waves.filter((wave) => wave.age >= LIFETIME);
    for (const wave of done) {
      this.group.remove(wave.mesh);
      wave.mesh.material.dispose();
    }
    if (done.length) this.waves = this.waves.filter((wave) => wave.age < LIFETIME);
  }

  get active() {
    return this.waves.length > 0;
  }

  dispose() {
    for (const wave of this.waves) wave.mesh.material.dispose();
    this.waves = [];
    this.geometry.dispose();
    this.group.clear();
  }
}
