import * as THREE from 'three';
import { featureGroup } from '../../../domain/policies/ExplanationNarrative.js';
import { createRadialGlowTexture } from '../glowTextures.js';
import { DataVisual } from '../stage/DataVisual.js';
import { createGlowLineMaterial, createGlowPointsMaterial } from './materials.js';
import { forceField } from './forceField.js';

const PARTICLES_PER_FULL_SHARE = 260;
const MIN_PARTICLES = 18;
const UP_COLOR = '#fb923c';
const DOWN_COLOR = '#38bdf8';
const GHOST_FORCES = 6;

/**
 * 2.5 — A magyarázat erőtere: a becslés magja körül a jellemzőcsoportok
 * „erővonalai”. Minden csoport egy fénysugár, amelyen részecskék áramlanak a
 * mag felé; a sugár hossza és sűrűsége a csoport fontossági részesedése. A
 * meleg (felső) erők növelik, a hideg (alsó) erők csökkentik a várható ingadozást.
 *
 * Adat: `{ drivers }` (élő magyarázat). Adat nélkül halvány, irány nélküli
 * erővonal-szellemek keringenek — számok és csoportnevek nélkül.
 */
export class ForceFieldVisual extends DataVisual {
  build(data) {
    this.streams = [];
    this.#buildCore();
    if (this.dormant || !data.drivers?.length) {
      this.#buildGhost();
      return;
    }
    this.forces = forceField(data.drivers);
    this.forces.forEach((force) => this.#buildStream(force));
  }

  #buildCore() {
    const texture = createRadialGlowTexture([
      [0, 'rgba(255,255,255,1)'],
      [0.25, 'rgba(226,232,240,0.6)'],
      [1, 'rgba(148,163,184,0)'],
    ], 128);
    this.core = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: '#f1f5f9', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.core.scale.set(9, 9, 1);
    this.group.add(this.core);
  }

  #buildStream(force) {
    const color = force.direction === 'up' ? UP_COLOR : DOWN_COLOR;
    const origin = new THREE.Vector3(...force.origin);
    const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([origin, new THREE.Vector3()]), createGlowLineMaterial({ color, opacity: 0.25 + force.share * 0.6 }));
    beam.userData.force = force;

    // Az erő forrása: a részesedéssel arányos fénypont a sugár végén.
    const source = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(force.origin, 3)),
      createGlowPointsMaterial({ color, size: 2 + force.share * 6 }),
    );
    source.userData.force = force;

    const count = Math.max(MIN_PARTICLES, Math.round(force.share * PARTICLES_PER_FULL_SHARE));
    const positions = new Float32Array(count * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particles = new THREE.Points(geometry, createGlowPointsMaterial({ color, size: 0.55, opacity: 0.85 }));
    const seeds = Float32Array.from({ length: count * 2 }, (_, i) => ((Math.sin((i + 1) * 91.7 + force.length) * 43758.5453) % 1 + 1) % 1);

    this.group.add(beam, source, particles);
    this.pickables.push(beam, source);
    this.streams.push({ origin, particles, seeds, speed: 0.18 + force.share * 0.35, spread: 0.6 + force.share * 2.2 });
  }

  #buildGhost() {
    for (let i = 0; i < GHOST_FORCES; i += 1) {
      const angle = (i / GHOST_FORCES) * Math.PI * 2;
      const origin = new THREE.Vector3(Math.cos(angle) * 14, (i % 2 ? 1 : -1) * 6, Math.sin(angle) * 14);
      const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([origin, new THREE.Vector3()]), createGlowLineMaterial({ color: '#475569', opacity: 0.3 }));
      this.group.add(beam);
    }
    this.core.material.color.set('#64748b');
  }

  framing() {
    return {
      position: new THREE.Vector3(26, 14, 38),
      target: new THREE.Vector3(0, 0, 0),
      minDistance: 14,
      maxDistance: 120,
    };
  }

  describe(hit) {
    const force = hit.object.userData.force;
    if (!force) return null;
    const group = featureGroup(force.group);
    const effect = force.direction === 'up' ? 'növeli' : 'csökkenti';
    return `${group.label} · ${Math.round(force.share * 100)} %\nforrás: ${group.why}\nhatás: ${effect} a várható ingadozást`;
  }

  animate(time) {
    const pulse = 1 + 0.06 * Math.sin(time * 2.2);
    this.core.scale.set(9 * pulse, 9 * pulse, 1);
    if (this.reducedMotion) {
      if (!this.settled) this.streams.forEach((stream) => this.#placeParticles(stream, 0));
      this.settled = true;
      return;
    }
    this.group.rotation.y = time * 0.04;
    for (const stream of this.streams) this.#placeParticles(stream, time);
  }

  /** A részecskék a forrásból a mag felé áramlanak, a mag közelében összeszűkülő csóvában. */
  #placeParticles(stream, time) {
    const attribute = stream.particles.geometry.getAttribute('position');
    const count = attribute.count;
    for (let i = 0; i < count; i += 1) {
      const t = (stream.seeds[i * 2] + time * stream.speed) % 1;
      const angle = stream.seeds[i * 2 + 1] * Math.PI * 2 + time * 0.8;
      const radius = stream.spread * (1 - t) * 0.5;
      const along = 1 - t;
      attribute.array[i * 3] = stream.origin.x * along + Math.cos(angle) * radius;
      attribute.array[i * 3 + 1] = stream.origin.y * along + Math.sin(angle) * radius;
      attribute.array[i * 3 + 2] = stream.origin.z * along + Math.sin(angle + 1.3) * radius;
    }
    attribute.needsUpdate = true;
  }
}
