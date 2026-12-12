import * as THREE from 'three';
import { Easing } from '../../../core/motion/Easing.js';
import { FOREST_VERSION_COLORS } from '../BoostingForest.js';
import { DataVisual } from '../stage/DataVisual.js';
import { createGlowLineMaterial, createGlowPointsMaterial, ringPoints } from './materials.js';
import { GALAXY_COLUMNS, GALAXY_RING, GALAXY_SPACING, experimentGalaxies } from './experimentGalaxy.js';

const FORM_SECONDS = 2.2;
const SPIN = 0.05;
const FALLBACK_COLORS = ['#a78bfa', '#4ade80', '#f472b6'];

const pct = (value) => `${Math.round(value * 100)} %`;

/**
 * 2.4 — Kísérleti galaxisok: sávonként egy spirál, verziónként egy kar. A
 * csillag sugara a dátumpár vesztesége a referenciához képest; a halvány
 * referencia-gyűrűn belüli csillag verte a referenciát. A galaxisok lassan
 * forognak (a forgás nem adat); belépéskor a csillagok a magból spiráloznak ki.
 *
 * Adat: `{ bands: BandComparison[], versions: string[] }`.
 */
export class ExperimentGalaxyVisual extends DataVisual {
  build(data) {
    this.form = this.reducedMotion ? 1 : 0;
    this.spinners = [];
    if (this.dormant || !data.bands.length) {
      this.#buildGhost();
      return;
    }
    this.versions = data.versions;
    this.galaxies = experimentGalaxies(
      data.bands.map((band) => ({ key: band.key, title: band.title, lossMetric: band.lossMetric, pairs: band.pairs })),
      data.versions,
    );
    this.galaxies.forEach((galaxy) => this.#buildGalaxy(galaxy));
  }

  #color(version) {
    return FOREST_VERSION_COLORS[version] ?? FALLBACK_COLORS[this.versions.indexOf(version) % FALLBACK_COLORS.length];
  }

  #buildGalaxy(galaxy) {
    const pivot = new THREE.Group();
    pivot.position.fromArray(galaxy.center);
    this.group.add(pivot);
    this.spinners.push(pivot);

    // Referencia-gyűrű: a referenciával azonos veszteség.
    const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(ringPoints(0, 0, GALAXY_RING, 96)), createGlowLineMaterial({ color: '#e2e8f0', opacity: 0.4 }));
    ring.rotation.z = Math.PI / 2; // a ringPoints az y–z síkban rajzol; a galaxis az x–z síkban fekszik
    pivot.add(ring);

    // Mag: halvány fénypont.
    const core = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)),
      createGlowPointsMaterial({ color: '#fef3c7', size: 6, opacity: 0.55 }),
    );
    pivot.add(core);

    for (const version of this.versions) {
      const own = galaxy.stars.filter((star) => star.version === version);
      if (!own.length) continue;
      const local = own.map((star) => [star.position[0] - galaxy.center[0], star.position[1], star.position[2] - galaxy.center[2]]);
      const target = new Float32Array(local.flat());
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(this.reducedMotion ? target.slice() : new Float32Array(target.length), 3));
      const points = new THREE.Points(geometry, createGlowPointsMaterial({ color: this.#color(version), size: 2.8 }));
      points.userData = { stars: own, target, galaxy };
      // A kar vonala időrendben köti össze a csillagokat (a veszteség alakulása).
      const arm = new THREE.Line(new THREE.BufferGeometry().setFromPoints(local.map((p) => new THREE.Vector3(...p))), createGlowLineMaterial({ color: this.#color(version), opacity: 0.3 }));
      arm.userData.arm = true;
      pivot.add(arm, points);
      this.pickables.push(points);
    }
  }

  #buildGhost() {
    const pivot = new THREE.Group();
    const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(ringPoints(0, 0, GALAXY_RING, 96)), createGlowLineMaterial({ color: '#475569', opacity: 0.4 }));
    ring.rotation.z = Math.PI / 2;
    pivot.add(ring);
    this.group.add(pivot);
    this.spinners.push(pivot);
  }

  framing() {
    const count = this.galaxies?.length ?? 1;
    const columns = Math.min(GALAXY_COLUMNS, count);
    const rows = Math.ceil(count / columns);
    // A széles, alacsony vásznon a sor szélessége a döntő; enyhén felülről.
    const distance = Math.max(40, columns * GALAXY_SPACING * 0.3 + rows * 8);
    return {
      position: new THREE.Vector3(0, distance * 0.52, distance * 0.82),
      target: new THREE.Vector3(0, -2, 0),
      minDistance: 12,
      maxDistance: distance * 3,
    };
  }

  describe(hit) {
    const stars = hit.object.userData.stars;
    const star = stars?.[hit.index];
    if (!star) return null;
    const { galaxy } = hit.object.userData;
    const metric = galaxy.lossMetric ? ` (${galaxy.lossMetric})` : '';
    return [
      `${galaxy.title} · ${star.version} · pár #${star.pair.pairId}`,
      `${star.pair.forecastDate} · veszteség${metric} ${star.pair.losses[star.version].toFixed(3)} vs. referencia ${star.pair.referenceLoss.toFixed(3)}`,
      `${star.beatsReference ? 'a referenciánál jobb' : 'a referenciánál rosszabb'} (${star.relative >= 0 ? '+' : ''}${(star.relative * 100).toFixed(1)} %) · e sávban ${pct(galaxy.wins[star.version])}-ban verte`,
      galaxy.stretch > 1 ? `sugárirány ${galaxy.stretch.toFixed(0)}× nyújtva (apró eltérések)` : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  animate(time, dt) {
    if (!this.reducedMotion) for (const pivot of this.spinners) pivot.rotation.y += dt * SPIN;
    if (this.form < 1) this.#animateForm(dt);
  }

  /** A csillagok a magból spiráloznak ki a helyükre. */
  #animateForm(dt) {
    this.form = Math.min(1, this.form + dt / FORM_SECONDS);
    for (const points of this.pickables) {
      const { target } = points.userData;
      const attribute = points.geometry.getAttribute('position');
      const count = target.length / 3;
      for (let i = 0; i < count; i += 1) {
        const delay = (i / Math.max(1, count)) * 0.4;
        const t = Easing.outCubic(Math.max(0, Math.min(1, (this.form - delay) / 0.6)));
        const x = target[i * 3];
        const z = target[i * 3 + 2];
        const swirl = (1 - t) * 2.4;
        const cos = Math.cos(swirl);
        const sin = Math.sin(swirl);
        attribute.array[i * 3] = (x * cos - z * sin) * t;
        attribute.array[i * 3 + 1] = target[i * 3 + 1] * t;
        attribute.array[i * 3 + 2] = (x * sin + z * cos) * t;
      }
      attribute.needsUpdate = true;
    }
  }
}
