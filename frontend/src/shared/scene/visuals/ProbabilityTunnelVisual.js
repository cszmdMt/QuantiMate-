import * as THREE from 'three';
import { Easing } from '../../../core/motion/Easing.js';
import { formatPrice, formatReturn } from '../../../domain/policies/Formatters.js';
import { createRadialGlowTexture } from '../glowTextures.js';
import { DataVisual } from '../stage/DataVisual.js';
import { createGlowLineMaterial, createGlowPointsMaterial, createHoloGlassMaterial, loftTube, ringPoints } from './materials.js';
import { DAY_UNIT, probabilityTunnel } from './probabilityTunnel.js';

const GROW_SECONDS = 1.8;
const FLOW_PARTICLES = 220;
const INSIDE = new THREE.Color('#4ade80');
const OUTSIDE = new THREE.Color('#fb7185');
const FUTURE = '#38bdf8';
const CORE = '#a5f3fc';
const PAST = '#818cf8';

/**
 * 2.1 — Valószínűségi alagút: a jövőbe nyúló, egymásba ágyazott áttetsző
 * csövek (külső: 90 %, belső: 50 % sáv), mögöttük a múlt napi sávjai és a
 * valós ár izzó szála. A horizontoknál (1/5/21 nap) fénygyűrű jelöli az ismert
 * pontot; a köztes szakasz interpolált. A csőben részecskék áramlanak a jövő felé.
 *
 * Adat: `{ forecast: ForecastModel, history: LedgerEntry[] }`. Adat nélkül egy
 * semleges, számok nélküli „szellem-kúp” jelenik meg.
 */
export class ProbabilityTunnelVisual extends DataVisual {
  build(data) {
    this.grow = this.reducedMotion ? 1 : 0;
    if (this.dormant) {
      this.#buildGhost();
      return;
    }
    const { forecast, history } = data;
    this.forecast = forecast;
    this.tunnel = probabilityTunnel(
      { originPrice: forecast.originPrice, horizons: forecast.horizons.map((h) => ({ horizon: h.horizon, band90: h.band90, band50: h.band50, median: h.median })) },
      history ?? [],
    );
    const future = this.tunnel.slices.filter((s) => s.kind === 'future');
    const past = this.tunnel.slices.filter((s) => s.kind === 'history');

    this.outer = this.#tube(future.map((s) => ({ x: s.x, cy: s.center, r: Math.max(0.05, s.r90) })), FUTURE, 0.32, 0.8);
    this.inner = this.#tube(future.map((s) => ({ x: s.x, cy: s.center50, r: Math.max(0.03, s.r50) })), CORE, 0.5, 0.4);
    if (past.length > 1) this.past = this.#tube(past.map((s) => ({ x: s.x, cy: s.center, r: Math.max(0.05, s.r90) })), PAST, 0.22, 0);

    this.#buildHorizonRings(future.filter((s) => s.known));
    this.#buildThread();
    this.#buildMedian(future);
    this.#buildOrigin();
    this.#buildFlow(future);
    this.#buildAxis(past, future);
    this.futureLength = this.tunnel.futureDays * DAY_UNIT;
  }

  #tube(rings, color, opacity, flow) {
    const material = createHoloGlassMaterial({ color, opacity, flow });
    const mesh = new THREE.Mesh(loftTube(rings, 56), material);
    this.group.add(mesh);
    return mesh;
  }

  #buildHorizonRings(knownSlices) {
    this.ringObjects = knownSlices.map((slice) => {
      const geometry = new THREE.BufferGeometry().setFromPoints(ringPoints(slice.x, slice.center, slice.r90));
      const ring = new THREE.Line(geometry, createGlowLineMaterial({ color: '#e0f2fe', opacity: 0.95 }));
      ring.userData.slice = slice;
      const inner = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(ringPoints(slice.x, slice.center50, slice.r50)),
        createGlowLineMaterial({ color: CORE, opacity: 0.7 }),
      );
      inner.userData.slice = slice;
      this.group.add(ring, inner);
      this.pickables.push(ring, inner);
      return ring;
    });
  }

  /** A valós ár szála: realizált záróárak, zöld = a sávban, piros = sávon kívül. */
  #buildThread() {
    const points = this.tunnel.thread;
    if (points.length === 0) return;
    const positions = new Float32Array(points.length * 3);
    const colors = new Float32Array(points.length * 3);
    points.forEach((point, i) => {
      positions.set([point.x, point.y, 0], i * 3);
      const color = point.inside === false ? OUTSIDE : INSIDE;
      colors.set([color.r, color.g, color.b], i * 3);
    });
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    lineGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.thread = new THREE.Line(lineGeometry, createGlowLineMaterial({ vertexColors: true, opacity: 0.95 }));
    const dotGeometry = new THREE.BufferGeometry();
    dotGeometry.setAttribute('position', new THREE.BufferAttribute(positions.slice(), 3));
    dotGeometry.setAttribute('color', new THREE.BufferAttribute(colors.slice(), 3));
    this.dots = new THREE.Points(dotGeometry, createGlowPointsMaterial({ vertexColors: true, size: 1.1 }));
    this.group.add(this.thread, this.dots);
    this.pickables.push(this.dots);
  }

  /** A medián vonala a jövőben (szaggatott: az ármodell irányt nem jósol). */
  #buildMedian(future) {
    const points = future.map((s) => new THREE.Vector3(s.x, s.median, 0));
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(geometry, new THREE.LineDashedMaterial({ color: '#f8fafc', dashSize: 0.8, gapSize: 0.6, transparent: true, opacity: 0.55, depthWrite: false }));
    line.computeLineDistances();
    this.group.add(line);
  }

  #buildOrigin() {
    const texture = createRadialGlowTexture([
      [0, 'rgba(255,255,255,1)'],
      [0.2, 'rgba(255,240,220,0.7)'],
      [1, 'rgba(255,200,150,0)'],
    ], 128);
    this.origin = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: '#ffe8cc', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.origin.scale.set(6, 6, 1);
    this.group.add(this.origin);
  }

  /** Részecskék a csőben: a mai napból a jövő felé áramlanak, a sáv szélességén belül szórva. */
  #buildFlow(future) {
    this.flowSlices = future;
    this.flowSeeds = Float32Array.from({ length: FLOW_PARTICLES * 3 }, (_, i) => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1);
    this.flowPositions = new Float32Array(FLOW_PARTICLES * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.flowPositions, 3));
    this.flow = new THREE.Points(geometry, createGlowPointsMaterial({ color: '#bae6fd', size: 0.45, opacity: 0.8 }));
    this.group.add(this.flow);
  }

  /** Halvány időtengely a 0. naptól, osztásokkal a horizontoknál. */
  #buildAxis(past, future) {
    const start = past.length ? past[0].x : 0;
    const end = future[future.length - 1].x;
    const axis = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(start, 0, 0), new THREE.Vector3(end + 4, 0, 0)]);
    this.group.add(new THREE.Line(axis, createGlowLineMaterial({ color: '#334155', opacity: 0.6 })));
  }

  #buildGhost() {
    // Semleges forma, adat nélkül: egyenletesen táguló kúp, számok és címkék nélkül.
    const rings = Array.from({ length: 22 }, (_, day) => ({ x: day * DAY_UNIT, cy: 0, r: Math.sqrt(day) * 2.4 + 0.05 }));
    this.outer = this.#tube(rings, '#64748b', 0.18, 0.3);
    this.futureLength = 21 * DAY_UNIT;
  }

  framing() {
    const length = this.futureLength ?? 34;
    const history = this.tunnel ? this.tunnel.historyDays * DAY_UNIT : 0;
    const span = length + history * 0.5;
    return {
      position: new THREE.Vector3(-span * 0.32, span * 0.42, span * 1.05),
      target: new THREE.Vector3(length * 0.32, 0, 0),
      minDistance: 10,
      maxDistance: span * 3,
    };
  }

  describe(hit) {
    const slice = hit.object.userData.slice;
    if (slice?.horizon) {
      const h = slice.horizon;
      const origin = this.forecast.originPrice;
      return [
        `+${h.horizon} nap`,
        `90 % sáv: ${formatPrice(h.band90[0])} – ${formatPrice(h.band90[1])} (${formatReturn(h.band90[0] / origin - 1, 1)} … ${formatReturn(h.band90[1] / origin - 1, 1)})`,
        `50 % sáv: ${formatPrice(h.band50[0])} – ${formatPrice(h.band50[1])}`,
      ].join('\n');
    }
    if (hit.object === this.dots && Number.isInteger(hit.index)) {
      const point = this.tunnel.thread[hit.index];
      if (!point) return null;
      const entry = point.entry;
      return [
        `${entry.targetDate ?? '—'} · záró ${formatPrice(entry.realized)}`,
        `előző napi 90 % sáv: ${formatPrice(entry.lower)} – ${formatPrice(entry.upper)}`,
        point.inside === false ? 'a sávon KÍVÜL zárt' : 'a sávon belül zárt',
      ].join('\n');
    }
    return null;
  }

  animate(time, dt) {
    for (const mesh of [this.outer, this.inner, this.past]) {
      if (mesh) mesh.material.uniforms.uTime.value = time;
    }
    // Növekedés: a kúp a mai napból „kinyúlik” a jövőbe.
    if (this.grow < 1) {
      this.grow = Math.min(1, this.grow + dt / GROW_SECONDS);
      const scale = Math.max(0.001, Easing.outCubic(this.grow));
      for (const mesh of [this.outer, this.inner]) if (mesh) mesh.scale.set(scale, Math.min(1, scale * 1.4), Math.min(1, scale * 1.4));
      for (const ring of this.ringObjects ?? []) ring.material.opacity = 0.95 * Easing.inCubic(this.grow);
    }
    if (this.origin) this.origin.material.opacity = 0.75 + 0.25 * Math.sin(time * 2.4);
    if (this.flow) this.#animateFlow(time);
  }

  #animateFlow(time) {
    const slices = this.flowSlices;
    const last = slices.length - 1;
    for (let i = 0; i < FLOW_PARTICLES; i += 1) {
      const seedA = this.flowSeeds[i * 3];
      const seedB = this.flowSeeds[i * 3 + 1];
      const seedC = this.flowSeeds[i * 3 + 2];
      const t = (seedA + time * (0.05 + seedB * 0.05)) % 1;
      const exact = t * last * this.grow;
      const index = Math.min(last - 1, Math.floor(exact));
      const f = exact - index;
      const a = slices[index];
      const b = slices[Math.min(last, index + 1)];
      const radius = (a.r50 + (b.r50 - a.r50) * f) * Math.sqrt(seedC) * 0.95;
      const angle = seedB * Math.PI * 2 + time * 0.3;
      const center = a.center50 + (b.center50 - a.center50) * f;
      this.flowPositions[i * 3] = a.x + (b.x - a.x) * f;
      this.flowPositions[i * 3 + 1] = center + Math.cos(angle) * radius;
      this.flowPositions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    this.flow.geometry.getAttribute('position').needsUpdate = true;
  }
}
