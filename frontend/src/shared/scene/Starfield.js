import * as THREE from 'three';
import { createPointGeometry, createPointMaterial } from './pointMaterial.js';
import { randomRange } from './random.js';

const STAR_COUNT = 1200;
const RING_DOTS = 140;

/**
 * Mélyűri háttér: ~1200 halvány, lassan sodródó mikrocsillag és egy
 * távoli, jégkék pontokból álló orbitális csillagkép-gyűrű.
 */
export class Starfield {
  constructor(rng) {
    this.group = new THREE.Group();
    this.materials = [];
    this.#buildStars(rng);
    this.#buildRing(rng);
  }

  #buildStars(rng) {
    const positions = new Float32Array(STAR_COUNT * 3);
    const colors = new Float32Array(STAR_COUNT * 3);
    const sizes = new Float32Array(STAR_COUNT);
    const phases = new Float32Array(STAR_COUNT);
    const alphas = new Float32Array(STAR_COUNT);
    const palette = ['#94a3b8', '#cbd5e1', '#64748b', '#bfdbfe', '#fde68a'].map((c) => new THREE.Color(c));
    const color = new THREE.Color();

    for (let i = 0; i < STAR_COUNT; i += 1) {
      const radius = randomRange(rng, 260, 760);
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi) * 0.75;
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

      color.copy(palette[Math.floor(rng() * palette.length)]).multiplyScalar(randomRange(rng, 0.25, 0.7));
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
      sizes[i] = randomRange(rng, 1.4, 3.2) * (rng() < 0.04 ? 1.8 : 1);
      phases[i] = rng();
      alphas[i] = 1;
    }

    const material = createPointMaterial({ twinkle: 0.55, opacity: 0.85 });
    this.materials.push(material);
    this.stars = new THREE.Points(createPointGeometry({ positions, colors, sizes, phases, alphas }), material);
    this.stars.frustumCulled = false;
    this.group.add(this.stars);
  }

  #buildRing(rng) {
    const ring = new THREE.Group();
    ring.rotation.set(THREE.MathUtils.degToRad(24), THREE.MathUtils.degToRad(-10), THREE.MathUtils.degToRad(6));
    ring.position.set(0, 0, -280);

    const positions = new Float32Array(RING_DOTS * 3);
    const colors = new Float32Array(RING_DOTS * 3);
    const sizes = new Float32Array(RING_DOTS);
    const phases = new Float32Array(RING_DOTS);
    const alphas = new Float32Array(RING_DOTS);
    const iceA = new THREE.Color('#64748b');
    const iceB = new THREE.Color('#94a3b8');
    const color = new THREE.Color();

    for (let i = 0; i < RING_DOTS; i += 1) {
      const angle = (i / RING_DOTS) * Math.PI * 2 + randomRange(rng, -0.012, 0.012);
      const radius = 300 + randomRange(rng, -5, 5);
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = Math.sin(angle) * radius;
      positions[i * 3 + 2] = randomRange(rng, -1.5, 1.5);
      color.copy(iceA).lerp(iceB, rng()).multiplyScalar(0.55);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
      sizes[i] = randomRange(rng, 1.6, 3.4);
      phases[i] = rng();
      alphas[i] = 1;
    }

    const dotMaterial = createPointMaterial({ twinkle: 0.4, opacity: 0.6 });
    this.materials.push(dotMaterial);
    const dots = new THREE.Points(createPointGeometry({ positions, colors, sizes, phases, alphas }), dotMaterial);
    dots.frustumCulled = false;
    ring.add(dots);

    // Ritkás geometriai ívek: szomszédos pontok összekötése, néha kihagyva,
    // néha egy-egy rövid húrral a gyűrűn belül.
    const segments = [];
    const segmentColors = [];
    const push = (a, b, intensity) => {
      segments.push(positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2]);
      segments.push(positions[b * 3], positions[b * 3 + 1], positions[b * 3 + 2]);
      for (let k = 0; k < 2; k += 1) segmentColors.push(0.36 * intensity, 0.42 * intensity, 0.52 * intensity);
    };
    let runOn = true;
    for (let i = 0; i < RING_DOTS; i += 1) {
      if (rng() < 0.12) runOn = !runOn;
      if (runOn) push(i, (i + 1) % RING_DOTS, 1);
      if (rng() < 0.06) push(i, (i + 3 + Math.floor(rng() * 4)) % RING_DOTS, 0.6);
    }
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(segments, 3));
    lineGeometry.setAttribute('color', new THREE.Float32BufferAttribute(segmentColors, 3));
    const lines = new THREE.LineSegments(
      lineGeometry,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    lines.frustumCulled = false;
    ring.add(lines);

    this.ring = ring;
    this.group.add(ring);
  }

  setPointScale(scale) {
    for (const material of this.materials) material.uniforms.uScale.value = scale;
  }

  update(time, dt) {
    for (const material of this.materials) material.uniforms.uTime.value = time;
    this.stars.rotation.y += dt * 0.006;
    this.stars.rotation.x = Math.sin(time * 0.02) * 0.04;
    this.ring.rotation.z += dt * 0.012;
  }
}
