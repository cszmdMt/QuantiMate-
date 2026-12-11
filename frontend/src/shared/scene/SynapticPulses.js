import * as THREE from 'three';
import { createPointGeometry, createPointMaterial } from './pointMaterial.js';
import { randomRange } from './random.js';

const CAPACITY = 460;
const AMBIENT_TARGET = 170;
const TRAIL = 3; // fej + két halványuló uszály-pont
const TRAIL_SPACING = 1.3;
const MAX_SPAWNS_PER_FRAME = 8;
const WHITE = new THREE.Color('#ffffff');

/**
 * Élő szinaptikus jelek: fénylő energiacsomagok, amelyek az indákon,
 * a helyi hálón és a hidakon haladnak — a magtól kifelé és befelé is,
 * be- és kiúszó életciklussal. A `burst` szinkronizált, gyors
 * impulzuszáport indít a mag és a megadott fürtök között.
 */
export class SynapticPulses {
  /**
   * @param {object[]} clusters a `NeuralClusters.clusters` tömb
   * @param {import('./SignalPath.js').SignalPath[]} bridgePaths fürtközi hidak
   * @param {() => number} rng
   */
  constructor(clusters, bridgePaths, rng) {
    this.clusters = clusters;
    this.bridgePaths = bridgePaths;
    this.rng = rng;
    this.hovered = null;
    this.slots = Array.from({ length: CAPACITY }, () => ({
      active: false,
      ambient: false,
      path: null,
      distance: 0,
      speed: 0,
      direction: 1,
      delay: 0,
      size: 1,
      brightness: 1,
    }));

    const vertexCount = CAPACITY * TRAIL;
    this.positions = new Float32Array(vertexCount * 3);
    this.colors = new Float32Array(vertexCount * 3);
    this.sizes = new Float32Array(vertexCount);
    this.alphas = new Float32Array(vertexCount);
    const phases = new Float32Array(vertexCount);

    const geometry = createPointGeometry({
      positions: this.positions,
      colors: this.colors,
      sizes: this.sizes,
      phases,
      alphas: this.alphas,
    });
    for (const name of ['position', 'aColor', 'aSize', 'aAlpha']) {
      geometry.getAttribute(name).setUsage(THREE.DynamicDrawUsage);
    }
    this.geometry = geometry;
    this.material = createPointMaterial({ twinkle: 0, opacity: 1 });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.color = new THREE.Color();

    // Kezdő állapot: a jelek már a pályák különböző pontjain járnak,
    // így az első képkockától élőnek hat a háló.
    for (let i = 0; i < AMBIENT_TARGET; i += 1) this.#spawnAmbient(rng() * 0.9);
  }

  setHovered(index) {
    this.hovered = index;
  }

  setPointScale(scale) {
    this.material.uniforms.uScale.value = scale;
  }

  #freeSlot() {
    return this.slots.find((slot) => !slot.active) ?? null;
  }

  #randomItem(list) {
    return list[Math.floor(this.rng() * list.length)];
  }

  #launch(path, options) {
    const slot = this.#freeSlot();
    if (!slot || !path) return;
    slot.active = true;
    slot.ambient = options.ambient ?? false;
    slot.path = path;
    slot.direction = options.direction ?? 1;
    slot.distance = (options.progress ?? 0) * path.length;
    slot.speed = options.speed;
    slot.delay = options.delay ?? 0;
    slot.size = options.size ?? 1;
    slot.brightness = options.brightness ?? 1;
  }

  #pickCluster() {
    // A szunnyadó fürtökön ritkábban fut jel: aktivitással súlyozott választás.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const cluster = this.#randomItem(this.clusters);
      if (this.rng() < 0.12 + 0.88 * cluster.activity) return cluster;
    }
    return this.#randomItem(this.clusters);
  }

  #spawnAmbient(progress = 0) {
    const rng = this.rng;
    const cluster = this.#pickCluster();
    const roll = rng();
    let path;
    let speed;
    if (roll < 0.42) {
      path = this.#randomItem(cluster.tendrilPaths);
      speed = randomRange(rng, 16, 30);
    } else if (roll < 0.9) {
      path = this.#randomItem(cluster.localPaths);
      speed = randomRange(rng, 5, 11);
    } else {
      path = this.bridgePaths.length > 0 ? this.#randomItem(this.bridgePaths) : this.#randomItem(cluster.localPaths);
      speed = randomRange(rng, 14, 24);
    }
    this.#launch(path, {
      ambient: true,
      progress,
      speed,
      direction: rng() < 0.62 ? 1 : -1,
      size: randomRange(rng, 0.9, 1.5),
      brightness: randomRange(rng, 0.7, 1.15),
    });
  }

  /**
   * Szinkron impulzuszápor a mag és a megadott fürtök között.
   * @param {number[]} clusterIndices
   * @param {number} intensity 0..1.5
   */
  burst(clusterIndices, intensity = 1) {
    const rng = this.rng;
    for (const index of clusterIndices) {
      const cluster = this.clusters[index];
      if (!cluster) continue;
      const waves = Math.round(26 * intensity);
      for (let i = 0; i < waves; i += 1) {
        this.#launch(this.#randomItem(cluster.tendrilPaths), {
          speed: randomRange(rng, 70, 115),
          direction: rng() < 0.7 ? 1 : -1,
          delay: Math.floor(i / 6) * 0.11 + rng() * 0.05,
          size: randomRange(rng, 1.5, 2.2),
          brightness: 1.6,
        });
      }
      const local = Math.round(18 * intensity);
      for (let i = 0; i < local; i += 1) {
        this.#launch(this.#randomItem(cluster.localPaths), {
          speed: randomRange(rng, 22, 40),
          direction: rng() < 0.5 ? 1 : -1,
          delay: 0.25 + rng() * 0.5,
          size: randomRange(rng, 1.1, 1.6),
          brightness: 1.4,
        });
      }
    }
  }

  update(dt) {
    const rng = this.rng;
    let ambientCount = 0;
    for (const slot of this.slots) if (slot.active && slot.ambient) ambientCount += 1;
    let spawns = 0;
    while (ambientCount < AMBIENT_TARGET && spawns < MAX_SPAWNS_PER_FRAME) {
      this.#spawnAmbient(0);
      ambientCount += 1;
      spawns += 1;
    }

    // Kiemelt fürt: folyamatos extra jelek az indáin.
    if (this.hovered !== null && rng() < dt * 22) {
      const cluster = this.clusters[this.hovered];
      this.#launch(this.#randomItem(cluster.tendrilPaths), {
        speed: randomRange(rng, 38, 60),
        direction: rng() < 0.6 ? 1 : -1,
        size: randomRange(rng, 1.3, 1.8),
        brightness: 1.35,
      });
    }

    const { positions, colors, sizes, alphas, color } = this;
    this.slots.forEach((slot, slotIndex) => {
      const base = slotIndex * TRAIL;
      if (!slot.active || slot.delay > 0) {
        if (slot.active) slot.delay -= dt;
        for (let k = 0; k < TRAIL; k += 1) {
          sizes[base + k] = 0;
          alphas[base + k] = 0;
        }
        return;
      }

      const path = slot.path;
      slot.distance += slot.speed * dt;
      const progress = slot.distance / path.length;
      if (progress >= 1) {
        slot.active = false;
        for (let k = 0; k < TRAIL; k += 1) {
          sizes[base + k] = 0;
          alphas[base + k] = 0;
        }
        return;
      }

      const fadeIn = Math.min(1, progress / 0.12);
      const fadeOut = Math.min(1, (1 - progress) / 0.15);
      const life = fadeIn * fadeOut * slot.brightness;

      for (let k = 0; k < TRAIL; k += 1) {
        const behind = slot.distance - k * TRAIL_SPACING;
        const along = slot.direction > 0 ? behind : path.length - behind;
        const vertex = base + k;
        path.sampleInto(along, positions, vertex * 3);

        const colorT = Math.min(1, Math.max(0, along / path.length));
        color.copy(path.startColor).lerp(path.endColor, colorT);
        if (k === 0) color.lerp(WHITE, 0.35);
        colors[vertex * 3] = color.r;
        colors[vertex * 3 + 1] = color.g;
        colors[vertex * 3 + 2] = color.b;

        const falloff = k === 0 ? 1 : k === 1 ? 0.55 : 0.25;
        sizes[vertex] = behind < 0 ? 0 : slot.size * (k === 0 ? 1.35 : 1 - k * 0.25);
        alphas[vertex] = behind < 0 ? 0 : life * falloff;
      }
    });

    for (const name of ['position', 'aColor', 'aSize', 'aAlpha']) {
      this.geometry.getAttribute(name).needsUpdate = true;
    }
  }
}
