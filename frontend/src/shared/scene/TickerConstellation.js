import * as THREE from 'three';
import { Easing } from '../../core/motion/Easing.js';
import { CONSTELLATION_MAX_STARS, constellationLayout } from './constellationLayout.js';
import { createRadialGlowTexture } from './glowTextures.js';
import { createPointGeometry, createPointMaterial } from './pointMaterial.js';

const MORPH_SECONDS = 1.8;
const STAR_SIZE = 5.2;

/**
 * A kiválasztott ticker csillagképe a háttérben, mögötte a téma színű köddel.
 * Tickerváltáskor a csillagok az új alakzatba úsznak (a régi helyükről), a
 * vonalak velük együtt húzódnak, a köd színe pedig átúszik az új árnyalatba.
 */
export class TickerConstellation {
  constructor() {
    this.group = new THREE.Group();
    const max = CONSTELLATION_MAX_STARS;
    this.current = new Float32Array(max * 3);
    this.from = new Float32Array(max * 3);
    this.to = new Float32Array(max * 3);
    this.alphaFrom = new Float32Array(max);
    this.alphaTo = new Float32Array(max);
    this.edges = [];
    this.edgesNext = [];
    this.morph = 1;

    const colors = new Float32Array(max * 3).fill(1);
    const sizes = new Float32Array(max).fill(STAR_SIZE);
    const phases = Float32Array.from({ length: max }, (_, i) => (i * 0.137) % 1);
    this.alphas = new Float32Array(max);
    this.starGeometry = createPointGeometry({ positions: this.current, colors, sizes, phases, alphas: this.alphas });
    this.starMaterial = createPointMaterial({ twinkle: 0.45, opacity: 0.9 });
    this.stars = new THREE.Points(this.starGeometry, this.starMaterial);
    this.stars.frustumCulled = false;

    this.linePositions = new Float32Array((max - 1) * 6);
    this.lineGeometry = new THREE.BufferGeometry();
    this.lineGeometry.setAttribute('position', new THREE.BufferAttribute(this.linePositions, 3));
    this.lineMaterial = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.lines = new THREE.LineSegments(this.lineGeometry, this.lineMaterial);
    this.lines.frustumCulled = false;

    this.nebulaTexture = createRadialGlowTexture([
      [0, 'rgba(255,255,255,0.9)'],
      [0.35, 'rgba(255,255,255,0.28)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    this.nebulaMaterial = new THREE.SpriteMaterial({
      map: this.nebulaTexture,
      color: new THREE.Color('#0f3d33'),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.nebula = new THREE.Sprite(this.nebulaMaterial);
    this.nebula.position.set(-40, 60, -460);
    this.nebula.scale.set(980, 720, 1);

    this.accent = new THREE.Color('#34d399');
    this.accentFrom = this.accent.clone();
    this.accentTo = this.accent.clone();
    this.nebulaFrom = this.nebulaMaterial.color.clone();
    this.nebulaTo = this.nebulaMaterial.color.clone();

    this.group.add(this.nebula, this.lines, this.stars);
  }

  /**
   * Új téma. Az első hívás azonnali; a többi átúszik.
   * @param {{ seed: number, accentSoft: string, nebula: string }} theme
   * @param {{ immediate?: boolean }} [options]
   */
  setTheme(theme, { immediate = false } = {}) {
    const layout = constellationLayout(theme.seed);
    this.from.set(this.current);
    this.alphaFrom.set(this.alphas);
    this.to.fill(0);
    this.alphaTo.fill(0);
    layout.points.forEach((point, i) => {
      this.to.set(point, i * 3);
      this.alphaTo[i] = layout.brightness[i];
    });
    // A korábban nem létező csillagok a csillagkép közepéről nőnek ki.
    const center = layout.points[0];
    for (let i = 0; i < CONSTELLATION_MAX_STARS; i += 1) {
      if (this.alphaFrom[i] === 0) this.from.set(center, i * 3);
      if (this.alphaTo[i] === 0) this.to.set(this.from.subarray(i * 3, i * 3 + 3), i * 3);
    }
    this.edgesNext = layout.edges;
    this.accentFrom.copy(this.accent);
    this.accentTo.set(theme.accentSoft);
    this.nebulaFrom.copy(this.nebulaMaterial.color);
    this.nebulaTo.set(theme.nebula);
    this.morph = immediate ? 1 : 0;
    if (immediate) this.#apply(1);
  }

  setPointScale(scale) {
    this.starMaterial.uniforms.uScale.value = scale;
  }

  update(time, dt) {
    this.starMaterial.uniforms.uTime.value = time;
    if (this.morph < 1) {
      this.morph = Math.min(1, this.morph + dt / MORPH_SECONDS);
      this.#apply(Easing.inOutCubic(this.morph));
    }
    this.nebula.material.rotation = Math.sin(time * 0.03) * 0.08;
  }

  #apply(t) {
    for (let i = 0; i < this.current.length; i += 1) this.current[i] = this.from[i] + (this.to[i] - this.from[i]) * t;
    for (let i = 0; i < this.alphas.length; i += 1) this.alphas[i] = this.alphaFrom[i] + (this.alphaTo[i] - this.alphaFrom[i]) * t;
    // Az élek a fél útnál váltanak az új alakzatra (addig a régi vonalak húzódnak).
    if (t >= 0.5 || this.edges.length === 0) this.edges = this.edgesNext;
    this.#writeLines();
    this.accent.copy(this.accentFrom).lerp(this.accentTo, t);
    this.nebulaMaterial.color.copy(this.nebulaFrom).lerp(this.nebulaTo, t);

    const colors = this.starGeometry.getAttribute('aColor');
    for (let i = 0; i < CONSTELLATION_MAX_STARS; i += 1) colors.setXYZ(i, this.accent.r, this.accent.g, this.accent.b);
    colors.needsUpdate = true;
    this.starGeometry.getAttribute('position').needsUpdate = true;
    this.starGeometry.getAttribute('aAlpha').needsUpdate = true;
    this.lineMaterial.color.copy(this.accent);
    // Az átalakulás közepén a vonalak elhalványulnak, hogy a váltás ne legyen éles.
    this.lineMaterial.opacity = 0.22 * (0.25 + 0.75 * Math.abs(t * 2 - 1));
  }

  #writeLines() {
    this.linePositions.fill(0);
    this.edges.forEach(([a, b], k) => {
      this.linePositions.set(this.current.subarray(a * 3, a * 3 + 3), k * 6);
      this.linePositions.set(this.current.subarray(b * 3, b * 3 + 3), k * 6 + 3);
    });
    this.lineGeometry.getAttribute('position').needsUpdate = true;
    this.lineGeometry.setDrawRange(0, this.edges.length * 2);
  }

  dispose() {
    this.starGeometry.dispose();
    this.starMaterial.dispose();
    this.lineGeometry.dispose();
    this.lineMaterial.dispose();
    this.nebulaTexture.dispose();
    this.nebulaMaterial.dispose();
  }
}
