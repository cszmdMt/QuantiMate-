import * as THREE from 'three';
import { Easing } from '../../../core/motion/Easing.js';
import { REGIME_STATES } from '../../../domain/models/MarketBriefing.js';
import { DataVisual } from '../stage/DataVisual.js';
import { createGlowLineMaterial, createGlowPointsMaterial } from './materials.js';
import { TERRAIN_DAY_STEP, TERRAIN_HEIGHT, regimeSpans, volatilityTerrain } from './volatilityTerrain.js';

const RISE_SECONDS = 1.6;
const SCAN_SECONDS = 5;

/** Hideg → forró színskála (0…1): mélykék völgyek, ciánkék lejtők, borostyán–rózsaszín csúcsok. */
const STOPS = [
  [0, new THREE.Color('#0b1d4d')],
  [0.35, new THREE.Color('#1d6fd8')],
  [0.6, new THREE.Color('#22d3ee')],
  [0.8, new THREE.Color('#fbbf24')],
  [1, new THREE.Color('#f43f5e')],
];
const TONE_COLORS = { ok: '#4ade80', none: '#94a3b8', watch: '#fbbf24', alert: '#f43f5e' };

function heatColor(level, target) {
  const t = Math.max(0, Math.min(1, level));
  for (let i = 1; i < STOPS.length; i += 1) {
    if (t <= STOPS[i][0]) {
      const [a, colorA] = STOPS[i - 1];
      const [b, colorB] = STOPS[i];
      return target.copy(colorA).lerp(colorB, (t - a) / (b - a));
    }
  }
  return target.copy(STOPS[STOPS.length - 1][1]);
}

/**
 * 2.2 — Volatilitás-terep: a napló napi előrejelzéseinek horizontonkénti
 * sigmája hegyvidékként (x: idő, z: horizont, magasság/szín: napi egyenértékű
 * sigma). A rögzített horizontokat fénylő gerinc jelöli; a rezsimeket — csak
 * ahol a napló rögzítette — színes sáv az idővonal előtt. Pásztázó fénysík fut
 * végig rajta. Adat nélkül lapos, halvány rács.
 *
 * Adat: `VolatilitySurface`.
 */
export class VolatilityTerrainVisual extends DataVisual {
  build(surface) {
    this.rise = this.reducedMotion ? 1 : 0;
    if (this.dormant || surface.isEmpty) {
      this.#buildGhost();
      return;
    }
    this.surface = surface;
    this.terrain = volatilityTerrain(surface, { subdivisions: 4 });
    this.#buildMesh();
    this.#buildRidges();
    this.#buildRegimes();
    this.#buildScan();
  }

  #buildMesh() {
    const { columns, rows, heights, levels, xs } = this.terrain;
    const count = rows.length * columns;
    this.basePositions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const color = new THREE.Color();
    rows.forEach((row, r) =>
      xs.forEach((x, c) => {
        const i = r * columns + c;
        const height = Number.isFinite(heights[i]) ? heights[i] : 0;
        this.basePositions.set([x, height, row.z], i * 3);
        heatColor(Number.isFinite(levels[i]) ? levels[i] : 0, color);
        colors.set([color.r, color.g, color.b], i * 3);
      }),
    );
    const indices = [];
    const hole = (i) => !Number.isFinite(heights[i]);
    for (let r = 0; r < rows.length - 1; r += 1) {
      for (let c = 0; c < columns - 1; c += 1) {
        const a = r * columns + c;
        const b = a + 1;
        const d = a + columns;
        const e = d + 1;
        if (hole(a) || hole(b) || hole(d) || hole(e)) continue; // hiányzó adat: a felület ott nyitott
        indices.push(a, d, b, b, d, e);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.basePositions.slice(), 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.wire = new THREE.LineSegments(
      new THREE.WireframeGeometry(geometry),
      new THREE.LineBasicMaterial({ vertexColors: false, color: '#7dd3fc', transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.group.add(this.mesh, this.wire);
    this.pickables.push(this.mesh);
  }

  /** A rögzített horizontok gerince: fénylő vonal a felületen (a köztes sorok interpoláltak). */
  #buildRidges() {
    const { columns, rows, heights, xs } = this.terrain;
    this.ridges = [];
    rows.forEach((row, r) => {
      if (!row.known) return;
      const points = [];
      xs.forEach((x, c) => {
        const height = heights[r * columns + c];
        if (Number.isFinite(height)) points.push(new THREE.Vector3(x, height + 0.15, row.z));
      });
      if (points.length < 2) return;
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), createGlowLineMaterial({ color: '#e0f2fe', opacity: 0.85 }));
      line.userData.baseY = points.map((p) => p.y);
      this.ridges.push(line);
      this.group.add(line);
    });
  }

  /** Rezsim-sáv az idővonal előtt (csak a rögzített napokon). */
  #buildRegimes() {
    const spans = regimeSpans(this.surface.days);
    const front = this.terrain.rows[0].z - 3.2;
    for (const span of spans) {
      const tone = REGIME_STATES[span.state]?.tone ?? 'none';
      const from = this.terrain.xs[span.from] - TERRAIN_DAY_STEP / 2;
      const to = this.terrain.xs[span.to] + TERRAIN_DAY_STEP / 2;
      const bar = new THREE.Mesh(
        new THREE.PlaneGeometry(to - from, 1.1),
        new THREE.MeshBasicMaterial({ color: TONE_COLORS[tone], transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
      );
      bar.rotation.x = -Math.PI / 2;
      bar.position.set((from + to) / 2, 0.05, front);
      bar.userData.span = span;
      this.group.add(bar);
      this.pickables.push(bar);
    }
  }

  /** Pásztázó fénysík, ami időben végigsöpör a felületen. */
  #buildScan() {
    const depth = Math.abs(this.terrain.rows[this.terrain.rows.length - 1].z - this.terrain.rows[0].z) + 4;
    this.scan = new THREE.Mesh(
      new THREE.PlaneGeometry(depth, TERRAIN_HEIGHT * 1.3),
      new THREE.MeshBasicMaterial({ color: '#67e8f9', transparent: true, opacity: 0.06, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    );
    this.scan.rotation.y = Math.PI / 2;
    this.scan.position.y = TERRAIN_HEIGHT * 0.6;
    // Előre lefoglalt puffer: képkockánként csak az értékek és a rajzolt darabszám változik.
    const edgeGeometry = new THREE.BufferGeometry();
    edgeGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.terrain.rows.length * 3), 3));
    this.scanEdge = new THREE.Points(edgeGeometry, createGlowPointsMaterial({ color: '#cffafe', size: 0.9 }));
    this.group.add(this.scan, this.scanEdge);
  }

  #buildGhost() {
    const grid = new THREE.GridHelper(60, 30, '#334155', '#1e293b');
    grid.material.transparent = true;
    grid.material.opacity = 0.5;
    this.group.add(grid);
  }

  framing() {
    const width = this.terrain ? this.terrain.xs.length * TERRAIN_DAY_STEP : 60;
    return {
      position: new THREE.Vector3(-width * 0.18, width * 0.3, width * 0.55),
      target: new THREE.Vector3(width * 0.05, TERRAIN_HEIGHT * 0.35, 0),
      minDistance: 16,
      maxDistance: width * 2.2,
    };
  }

  describe(hit) {
    if (hit.object.userData.span) {
      const { span } = hit.object.userData;
      const days = this.surface.days;
      return `Rezsim: ${span.label}\n${days[span.from].originDate} → ${days[span.to].originDate}`;
    }
    if (hit.object !== this.mesh || !hit.point) return null;
    const local = this.group.worldToLocal(hit.point.clone());
    const { xs } = this.terrain;
    const column = Math.max(0, Math.min(xs.length - 1, Math.round((local.x - xs[0]) / TERRAIN_DAY_STEP)));
    const day = this.surface.days[column];
    const lines = [`${day.originDate} · ${day.mode ?? ''}`];
    this.surface.horizons.forEach((horizon, h) => {
      const sigma = day.sigma[h];
      lines.push(`${horizon} nap: σ ${Number.isFinite(sigma) ? `${(sigma * 100).toFixed(2)} %` : '—'}`);
    });
    if (Number.isFinite(day.volRatio)) lines.push(`vol-arány ${day.volRatio.toFixed(2)}`);
    if (day.regime) lines.push(`rezsim: ${day.regime.label}`);
    return lines.join('\n');
  }

  animate(time, dt) {
    if (!this.terrain) return;
    if (this.rise < 1) this.#animateRise(dt);
    this.#animateScan(time);
  }

  /** A hegyek a síkból emelkednek ki, a régi napoktól a frissek felé hullámozva. */
  #animateRise(dt) {
    this.rise = Math.min(1, this.rise + dt / RISE_SECONDS);
    const { columns } = this.terrain;
    const attribute = this.mesh.geometry.getAttribute('position');
    for (let i = 0; i < attribute.count; i += 1) {
      const column = i % columns;
      const delay = (column / Math.max(1, columns - 1)) * 0.45;
      const t = Easing.outCubic(Math.max(0, Math.min(1, (this.rise - delay) / 0.55)));
      attribute.array[i * 3 + 1] = this.basePositions[i * 3 + 1] * t;
    }
    attribute.needsUpdate = true;
    this.wire.scale.y = Easing.outCubic(this.rise);
    for (const ridge of this.ridges) ridge.scale.y = Easing.outCubic(this.rise);
    if (this.rise >= 1) this.mesh.geometry.computeVertexNormals();
  }

  #animateScan(time) {
    const { xs, columns, rows, heights } = this.terrain;
    const progress = this.reducedMotion ? 1 : (time % SCAN_SECONDS) / SCAN_SECONDS;
    const x = xs[0] + (xs[xs.length - 1] - xs[0]) * progress;
    this.scan.position.x = x;
    this.scan.material.opacity = this.reducedMotion ? 0 : 0.05 + 0.04 * Math.sin(progress * Math.PI);
    const column = Math.round((x - xs[0]) / TERRAIN_DAY_STEP);
    const attribute = this.scanEdge.geometry.getAttribute('position');
    const lift = Easing.outCubic(this.rise);
    let drawn = 0;
    rows.forEach((row, r) => {
      const height = heights[r * columns + column];
      if (!Number.isFinite(height)) return;
      attribute.array.set([x, height * lift + 0.3, row.z], drawn * 3);
      drawn += 1;
    });
    attribute.needsUpdate = true;
    this.scanEdge.geometry.setDrawRange(0, drawn);
  }
}
