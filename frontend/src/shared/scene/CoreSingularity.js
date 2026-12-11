import * as THREE from 'three';
import { createRadialGlowTexture } from './glowTextures.js';
import { createPointGeometry, createPointMaterial } from './pointMaterial.js';
import { randomRange } from './random.js';

const FILAMENT_COUNT = 190;
const SPARK_COUNT = 260;

function createGlowSprite(texture, scale, opacity) {
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.setScalar(scale);
  sprite.userData.baseScale = scale;
  sprite.userData.baseOpacity = opacity;
  return sprite;
}

/**
 * A központi „szingularitás”: fehéren izzó mag, meleg barack/arany korona,
 * széles narancs halo és 3D-ben kifelé sugárzó rövid filamentköteg.
 * Többfrekvenciás „lélegzéssel” és egy külső `flare` jellel animálódik.
 */
export class CoreSingularity {
  constructor(rng) {
    this.group = new THREE.Group();
    this.textures = [];

    const halo = createRadialGlowTexture([
      [0, 'rgba(255,170,110,0.55)'],
      [0.25, 'rgba(255,140,66,0.28)'],
      [0.6, 'rgba(255,120,50,0.07)'],
      [1, 'rgba(255,110,40,0)'],
    ]);
    const corona = createRadialGlowTexture([
      [0, 'rgba(255,245,225,1)'],
      [0.18, 'rgba(255,217,160,0.95)'],
      [0.45, 'rgba(255,158,94,0.45)'],
      [1, 'rgba(255,140,66,0)'],
    ]);
    const nucleus = createRadialGlowTexture([
      [0, 'rgba(255,255,255,1)'],
      [0.3, 'rgba(255,255,255,0.95)'],
      [0.62, 'rgba(255,236,210,0.35)'],
      [1, 'rgba(255,220,180,0)'],
    ]);
    this.textures.push(halo, corona, nucleus);

    this.halo = createGlowSprite(halo, 64, 0.62);
    this.corona = createGlowSprite(corona, 19, 0.95);
    this.nucleus = createGlowSprite(nucleus, 6.2, 1);
    this.group.add(this.halo, this.corona, this.nucleus);

    this.#buildFilaments(rng);
    this.#buildSparks(rng);
  }

  #buildFilaments(rng) {
    const positions = new Float32Array(FILAMENT_COUNT * 6);
    const colors = new Float32Array(FILAMENT_COUNT * 6);
    const direction = new THREE.Vector3();
    const hot = new THREE.Color('#fff4e0');
    const warm = new THREE.Color('#ff8c42');

    for (let i = 0; i < FILAMENT_COUNT; i += 1) {
      direction.set(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).normalize();
      const start = randomRange(rng, 0.3, 1.4);
      const end = randomRange(rng, 3.5, 11) * (rng() < 0.12 ? 1.6 : 1);
      positions.set([direction.x * start, direction.y * start, direction.z * start], i * 6);
      positions.set([direction.x * end, direction.y * end, direction.z * end], i * 6 + 3);
      const intensity = randomRange(rng, 0.55, 1.2);
      colors.set([hot.r * intensity, hot.g * intensity, hot.b * intensity], i * 6);
      // A külső vég sötétbe fut: additív keverésnél ez lágy elhalványulást ad.
      colors.set([warm.r * 0.05, warm.g * 0.05, warm.b * 0.05], i * 6 + 3);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.filamentMaterial = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.filaments = new THREE.LineSegments(geometry, this.filamentMaterial);
    this.group.add(this.filaments);
  }

  #buildSparks(rng) {
    const positions = new Float32Array(SPARK_COUNT * 3);
    const colors = new Float32Array(SPARK_COUNT * 3);
    const sizes = new Float32Array(SPARK_COUNT);
    const phases = new Float32Array(SPARK_COUNT);
    const alphas = new Float32Array(SPARK_COUNT);
    const gold = new THREE.Color('#ffd9a0');
    const ember = new THREE.Color('#ff9e5e');
    const color = new THREE.Color();
    const direction = new THREE.Vector3();

    for (let i = 0; i < SPARK_COUNT; i += 1) {
      direction.set(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).normalize();
      const radius = Math.pow(rng(), 1.8) * 9 + 0.6;
      positions.set([direction.x * radius, direction.y * radius, direction.z * radius], i * 3);
      color.copy(gold).lerp(ember, radius / 10).multiplyScalar(randomRange(rng, 0.6, 1.1));
      colors.set([color.r, color.g, color.b], i * 3);
      sizes[i] = randomRange(rng, 0.25, 0.75);
      phases[i] = rng();
      alphas[i] = 1;
    }
    this.sparkMaterial = createPointMaterial({ twinkle: 0.7, opacity: 1 });
    this.sparks = new THREE.Points(createPointGeometry({ positions, colors, sizes, phases, alphas }), this.sparkMaterial);
    this.group.add(this.sparks);
  }

  setPointScale(scale) {
    this.sparkMaterial.uniforms.uScale.value = scale;
  }

  /** @param {number} flare 0 = nyugalmi állapot, 1+ = felvillanás */
  update(time, flare) {
    const breath =
      1 + 0.055 * Math.sin(time * 1.25) + 0.03 * Math.sin(time * 2.9 + 1.1) + 0.018 * Math.sin(time * 5.3 + 2.4);
    const flareScale = 1 + flare * 0.55;

    this.nucleus.scale.setScalar(this.nucleus.userData.baseScale * breath * (1 + flare * 0.35));
    this.corona.scale.setScalar(this.corona.userData.baseScale * (breath * 0.6 + 0.4) * flareScale);
    this.halo.scale.setScalar(this.halo.userData.baseScale * (1 + (breath - 1) * 0.6) * (1 + flare * 0.4));

    this.corona.material.opacity = Math.min(1, this.corona.userData.baseOpacity * (0.92 + (breath - 1) * 1.6 + flare * 0.3));
    this.halo.material.opacity = Math.min(1, this.halo.userData.baseOpacity * (0.9 + (breath - 1) * 2 + flare * 0.6));
    this.corona.material.rotation = Math.sin(time * 0.37) * 0.25;
    this.halo.material.rotation = -time * 0.03;

    this.filaments.rotation.y = time * 0.07;
    this.filaments.rotation.x = Math.sin(time * 0.11) * 0.35;
    this.filaments.scale.setScalar(breath * (1 + flare * 0.7));
    this.filamentMaterial.opacity = Math.min(1, 0.7 + flare * 0.3 + (breath - 1) * 1.5);

    this.sparks.rotation.y = -time * 0.05;
    this.sparks.scale.setScalar(1 + flare * 0.4);
    this.sparkMaterial.uniforms.uTime.value = time;
    this.sparkMaterial.uniforms.uBoost.value = flare * 0.8;
  }
}
