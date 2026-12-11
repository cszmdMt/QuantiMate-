import * as THREE from 'three';
import { createPointGeometry, createPointMaterial } from './pointMaterial.js';
import { createRng, randomRange } from './random.js';

export const FOREST_VERSION_COLORS = Object.freeze({ V8: '#fb923c', 'V8.5': '#38bdf8' });

const BAND_SPACING = 7.5;
const ROW_OFFSET = 4.2;
const GROW_SECONDS = 3.2;
const BRANCH_SHRINK = 0.74;

/**
 * A választott LightGBM-fák számából (valós medián) az ágszintek száma:
 * logaritmikus, hogy az 5 fás „csemete” és az 1600 fás „lombkorona” is
 * olvasható maradjon (5 → 2, 100 → 6, 400 → 7, 800 → 8, 1600 → 9; 0 → mag).
 */
export function depthForTrees(trees) {
  if (!trees || trees <= 0) return 0;
  return Math.min(9, Math.max(2, Math.round(Math.log2(trees) / 1.2)));
}

/** Egy stilizált, rekurzívan elágazó fa szegmensei és levélpontjai. */
function growTree(rng, depth, base, up) {
  const segments = []; // { from, to, level }
  const leaves = [];
  const trunkLength = 1.5 + depth * 0.24;
  const axis = new THREE.Vector3();

  const branch = (from, direction, length, level) => {
    const to = from.clone().addScaledVector(direction, length);
    segments.push({ from, to, level });
    if (level + 1 >= depth) {
      leaves.push(to);
      return;
    }
    for (let k = 0; k < 2; k += 1) {
      axis.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).cross(direction).normalize();
      const spread = THREE.MathUtils.degToRad(randomRange(rng, 22, 38));
      const child = direction.clone().applyAxisAngle(axis, spread).lerp(up, 0.18).normalize();
      branch(to, child, length * BRANCH_SHRINK * randomRange(rng, 0.9, 1.08), level + 1);
    }
  };

  branch(base.clone(), up.clone(), trunkLength, 0);
  return { segments, leaves };
}

/**
 * „Boosting-erdő”: sávonként egy V8 és egy V8.5 fa a kísérleti fürt előtt.
 * A fák mérete a valós medián fa-számot követi, az ágak alakja stilizált.
 */
export class BoostingForest {
  /**
   * @param {{ groves: { key: string, label: string, version: string, trees: number }[],
   *           origin: THREE.Vector3, up: THREE.Vector3, scale: number }} spec
   */
  constructor({ groves, origin, up, side, forward }) {
    this.group = new THREE.Group();
    this.growth = 0;
    this.anchors = [];
    const rng = createRng(4242);

    const bandKeys = [...new Set(groves.map((g) => g.key))];
    const lineSegments = [];
    const leafPositions = [];
    const leafColors = [];
    const leafSizes = [];
    const seedPositions = [];
    const seedColors = [];
    const color = new THREE.Color();
    let maxDepth = 1;

    bandKeys.forEach((key, bandIndex) => {
      const lateral = (bandIndex - (bandKeys.length - 1) / 2) * BAND_SPACING;
      let topHeight = 1.5;
      for (const grove of groves.filter((g) => g.key === key)) {
        const rowOffset = grove.version === 'V8' ? -ROW_OFFSET : ROW_OFFSET;
        const base = origin.clone().addScaledVector(side, lateral).addScaledVector(forward, rowOffset);
        const versionColor = new THREE.Color(FOREST_VERSION_COLORS[grove.version] ?? '#c084fc');
        const depth = depthForTrees(grove.trees);
        maxDepth = Math.max(maxDepth, depth);

        if (depth === 0) {
          // Naiv választás: nincs fa, csak egy izzó mag a talajszinten.
          seedPositions.push(base.x, base.y, base.z);
          seedColors.push(versionColor.r, versionColor.g, versionColor.b);
          continue;
        }
        const { segments, leaves } = growTree(rng, depth, base, up);
        for (const segment of segments) {
          const shade = 0.35 + 0.65 * (segment.level / Math.max(1, depth - 1));
          lineSegments.push({ segment, color: versionColor.clone().multiplyScalar(shade) });
          topHeight = Math.max(topHeight, segment.to.clone().sub(base).dot(up));
        }
        for (const leaf of leaves) {
          leafPositions.push(leaf.x, leaf.y, leaf.z);
          color.copy(versionColor).lerp(new THREE.Color('#ffffff'), randomRange(rng, 0, 0.2)).multiplyScalar(0.75);
          leafColors.push(color.r, color.g, color.b);
          leafSizes.push(randomRange(rng, 0.3, 0.65));
        }
      }
      const label = groves.find((g) => g.key === key)?.label ?? key;
      this.anchors.push({
        key,
        label,
        position: origin.clone().addScaledVector(side, lateral).addScaledVector(up, topHeight + 1.6),
      });
    });

    // Ágak: szintek szerint rendezve, így a növekedés a drawRange-dzsel animálható.
    lineSegments.sort((a, b) => a.segment.level - b.segment.level);
    this.levelEnds = [];
    const positions = new Float32Array(lineSegments.length * 6);
    const colors = new Float32Array(lineSegments.length * 6);
    lineSegments.forEach(({ segment, color: c }, i) => {
      positions.set([segment.from.x, segment.from.y, segment.from.z, segment.to.x, segment.to.y, segment.to.z], i * 6);
      colors.set([c.r * 0.7, c.g * 0.7, c.b * 0.7, c.r, c.g, c.b], i * 6);
      this.levelEnds[segment.level] = (i + 1) * 2;
    });
    this.maxDepth = maxDepth;
    this.vertexCount = lineSegments.length * 2;

    const branchGeometry = new THREE.BufferGeometry();
    branchGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    branchGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    branchGeometry.setDrawRange(0, 0);
    this.branchMaterial = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.branches = new THREE.LineSegments(branchGeometry, this.branchMaterial);
    this.branches.frustumCulled = false;

    const leafCount = leafSizes.length;
    this.leafMaterial = createPointMaterial({ twinkle: 0.6, opacity: 0 });
    this.leaves = new THREE.Points(
      createPointGeometry({
        positions: new Float32Array(leafPositions),
        colors: new Float32Array(leafColors),
        sizes: new Float32Array(leafSizes),
        phases: Float32Array.from({ length: leafCount }, () => rng()),
        alphas: new Float32Array(leafCount).fill(1),
      }),
      this.leafMaterial,
    );
    this.leaves.frustumCulled = false;

    const seedCount = seedColors.length / 3;
    this.seedMaterial = createPointMaterial({ twinkle: 0.4, opacity: 0 });
    this.seeds = new THREE.Points(
      createPointGeometry({
        positions: new Float32Array(seedPositions),
        colors: new Float32Array(seedColors),
        sizes: new Float32Array(seedCount).fill(2.4),
        phases: Float32Array.from({ length: seedCount }, () => rng()),
        alphas: new Float32Array(seedCount).fill(1),
      }),
      this.seedMaterial,
    );
    this.seeds.frustumCulled = false;

    this.group.add(this.branches, this.leaves, this.seeds);
  }

  setPointScale(scale) {
    this.leafMaterial.uniforms.uScale.value = scale;
    this.seedMaterial.uniforms.uScale.value = scale;
  }

  /** Növekedés: a magok, majd szintenként az ágak, végül a levelek jelennek meg. */
  update(time, dt, instant = false) {
    this.growth = instant ? 1 : Math.min(1, this.growth + dt / GROW_SECONDS);
    const eased = 1 - Math.pow(1 - this.growth, 3);
    const levels = eased * this.maxDepth;
    const fullLevels = Math.floor(levels);
    const done = fullLevels > 0 ? this.levelEnds[Math.min(fullLevels, this.levelEnds.length) - 1] ?? 0 : 0;
    const next = this.levelEnds[Math.min(fullLevels, this.levelEnds.length - 1)] ?? this.vertexCount;
    const partial = Math.floor(((next - done) * (levels - fullLevels)) / 2) * 2;
    this.branches.geometry.setDrawRange(0, Math.min(this.vertexCount, done + partial));

    this.seedMaterial.uniforms.uOpacity.value = Math.min(1, this.growth * 3);
    this.leafMaterial.uniforms.uOpacity.value = Math.max(0, (this.growth - 0.75) / 0.25);
    this.leafMaterial.uniforms.uTime.value = time;
    this.seedMaterial.uniforms.uTime.value = time;
    this.group.rotation.z = Math.sin(time * 0.35) * 0.012;
  }

  dispose() {
    this.group.traverse((object) => {
      object.geometry?.dispose();
      object.material?.dispose();
    });
  }
}
