import * as THREE from 'three';
import { formatReturn } from '../../../domain/policies/Formatters.js';
import { DataVisual } from '../stage/DataVisual.js';
import { createGlowLineMaterial, createGlowPointsMaterial } from './materials.js';
import { RIBBON_HEIGHT, RIBBON_LENGTH, equityRibbon } from './equityRibbon.js';

const DRAW_SECONDS = 2.4;
const CALM = new THREE.Color('#22d3ee');
const DEEP = new THREE.Color('#f43f5e');
const TWIST = 0.9; // a szalag a visszaesésben elcsavarodik (radián, a legnagyobb visszaesésnél)

/**
 * 2.6 — Tőkegörbe-szalag: a stratégia tőkéje fényszalagként halad az időben
 * (log-skálán). A visszaesésekben a szalag kiszélesedik, elcsavarodik és
 * vörösbe fordul; mellette a benchmark halvány szálként fut. Belépéskor a
 * szalag balról jobbra „megíródik”, utána egy fénypont jár végig rajta.
 *
 * Adat: `BacktestReport` (equity, benchmark). Adat nélkül egy lapos, halvány szál.
 */
export class EquityRibbonVisual extends DataVisual {
  build(report) {
    this.draw = this.reducedMotion ? 1 : 0;
    const ribbon = this.dormant ? null : equityRibbon(report.equity ?? [], report.benchmark);
    if (!ribbon || ribbon.points.length < 2) {
      this.#buildGhost();
      return;
    }
    this.ribbon = ribbon;
    this.#buildRibbon();
    this.#buildSpine();
    if (ribbon.benchmark.length > 1) this.#buildBenchmark();
    this.#buildRunner();
    this.#buildBaseline();
  }

  #buildRibbon() {
    const { points, maxDrawdown } = this.ribbon;
    const positions = new Float32Array(points.length * 2 * 3);
    const colors = new Float32Array(points.length * 2 * 3);
    const color = new THREE.Color();
    points.forEach((point, i) => {
      const depth = maxDrawdown < 0 ? point.drawdown / maxDrawdown : 0; // 0…1
      const angle = depth * TWIST;
      const half = point.width / 2;
      // A szalag keresztmetszete a z tengely mentén, a visszaesés mélységével elforgatva.
      const dy = Math.sin(angle) * half;
      const dz = Math.cos(angle) * half;
      positions.set([point.x, point.y + dy, dz, point.x, point.y - dy, -dz], i * 6);
      color.copy(CALM).lerp(DEEP, Math.min(1, depth * 1.2));
      colors.set([color.r, color.g, color.b, color.r, color.g, color.b], i * 6);
    });
    const indices = [];
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.setDrawRange(0, this.reducedMotion ? indices.length : 0);
    this.indexCount = indices.length;
    this.surface = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.group.add(this.surface);
  }

  /** A szalag gerince: maga a tőkegörbe, ragyogó vonalként (ez a kijelölhető elem). */
  #buildSpine() {
    const { points } = this.ribbon;
    const geometry = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(p.x, p.y, 0)));
    geometry.setDrawRange(0, this.reducedMotion ? points.length : 0);
    this.spine = new THREE.Line(geometry, createGlowLineMaterial({ color: '#e0f2fe', opacity: 0.95 }));
    // Láthatatlan pontfelhő a kurzoros kijelöléshez (pontonkénti felirat).
    this.hitPoints = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.1, transparent: true, opacity: 0 }));
    this.group.add(this.spine, this.hitPoints);
    this.pickables.push(this.hitPoints);
  }

  #buildBenchmark() {
    const geometry = new THREE.BufferGeometry().setFromPoints(this.ribbon.benchmark.map((p) => new THREE.Vector3(p.x, p.y, -7)));
    this.bench = new THREE.Line(geometry, new THREE.LineDashedMaterial({ color: '#94a3b8', dashSize: 1.2, gapSize: 0.8, transparent: true, opacity: 0.5, depthWrite: false }));
    this.bench.computeLineDistances();
    this.group.add(this.bench);
  }

  /** A kezdőtőke szintje: vékony, halvány referencia-sík. */
  #buildBaseline() {
    const start = this.ribbon.points[0];
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-RIBBON_LENGTH / 2, start.y, 0), new THREE.Vector3(RIBBON_LENGTH / 2, start.y, 0)]),
      createGlowLineMaterial({ color: '#334155', opacity: 0.6 }),
    );
    this.group.add(line);
  }

  #buildRunner() {
    this.runner = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)),
      createGlowPointsMaterial({ color: '#ffffff', size: 3.2 }),
    );
    this.group.add(this.runner);
  }

  #buildGhost() {
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 80 }, (_, i) => new THREE.Vector3((i / 79 - 0.5) * RIBBON_LENGTH, Math.sin(i * 0.25) * 1.2, 0)),
      ),
      createGlowLineMaterial({ color: '#475569', opacity: 0.45 }),
    );
    this.group.add(line);
    this.ghostLine = line;
  }

  framing() {
    return {
      position: new THREE.Vector3(-RIBBON_LENGTH * 0.28, RIBBON_HEIGHT * 0.55, RIBBON_LENGTH * 0.62),
      target: new THREE.Vector3(RIBBON_LENGTH * 0.04, 0, 0),
      minDistance: 20,
      maxDistance: RIBBON_LENGTH * 2.2,
    };
  }

  describe(hit) {
    if (hit.object !== this.hitPoints || !Number.isInteger(hit.index)) return null;
    const point = this.ribbon.points[hit.index];
    if (!point) return null;
    const start = this.ribbon.points[0].value;
    return [
      point.date,
      `tőke ${point.value.toFixed(3)} · összesen ${formatReturn(point.value / start - 1)}`,
      point.drawdown < 0 ? `visszaesés a csúcstól ${formatReturn(point.drawdown)}` : 'új csúcs',
    ].join('\n');
  }

  animate(time, dt) {
    if (this.ghostLine) {
      this.ghostLine.material.opacity = 0.3 + 0.15 * Math.sin(time * 1.3);
      return;
    }
    const count = this.ribbon.points.length;
    if (this.draw < 1) {
      this.draw = Math.min(1, this.draw + dt / DRAW_SECONDS);
      const visible = Math.max(2, Math.round(this.draw * count));
      this.spine.geometry.setDrawRange(0, visible);
      this.surface.geometry.setDrawRange(0, Math.min(this.indexCount, (visible - 1) * 6));
    }
    // A fénypont az írás alatt a szalag élén jár, utána lassan végigfut rajta.
    const progress = this.draw < 1 ? this.draw : this.reducedMotion ? 1 : (time * 0.06) % 1;
    const index = Math.min(count - 1, Math.floor(progress * (count - 1)));
    const point = this.ribbon.points[index];
    const attribute = this.runner.geometry.getAttribute('position');
    attribute.setXYZ(0, point.x, point.y, 0);
    attribute.needsUpdate = true;
  }
}
