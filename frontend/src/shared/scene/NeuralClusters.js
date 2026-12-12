import * as THREE from 'three';
import { createPointGeometry, createPointMaterial } from './pointMaterial.js';
import { clamp01, gaussian, randomRange } from './random.js';
import { SignalPath } from './SignalPath.js';

const CORE_WARM = new THREE.Color('#fff1dc');
const CORE_OFFSET = 7;
const NEIGHBOURS = 3;
const NEIGHBOUR_MAX_DISTANCE = 10;
const TENDRIL_SAMPLES = 28;
const BRIDGE_SAMPLES = 22;
const MIN_HUBS = 5;

function lineMaterial(opacity) {
  return new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

function lineSegmentsFromPolylines(polylines, colorAt) {
  let segmentCount = 0;
  for (const points of polylines) segmentCount += points.length / 3 - 1;
  const positions = new Float32Array(segmentCount * 6);
  const colors = new Float32Array(segmentCount * 6);
  const color = new THREE.Color();
  let cursor = 0;
  polylines.forEach((points, lineIndex) => {
    const count = points.length / 3;
    for (let i = 0; i < count - 1; i += 1) {
      for (let k = 0; k < 2; k += 1) {
        const p = i + k;
        positions[cursor] = points[p * 3];
        positions[cursor + 1] = points[p * 3 + 1];
        positions[cursor + 2] = points[p * 3 + 2];
        colorAt(lineIndex, p / (count - 1), color);
        colors[cursor] = color.r;
        colors[cursor + 1] = color.g;
        colors[cursor + 2] = color.b;
        cursor += 3;
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** Kvadratikus Bézier-görbe mintavételezése enyhe szerves remegéssel. */
function sampleCurve(start, control, end, samples, jitter, rng) {
  const points = new Float32Array(samples * 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < samples; i += 1) {
    const t = i / (samples - 1);
    const inv = 1 - t;
    point
      .copy(start)
      .multiplyScalar(inv * inv)
      .addScaledVector(control, 2 * inv * t)
      .addScaledVector(end, t * t);
    if (i > 0 && i < samples - 1) {
      const envelope = Math.sin(t * Math.PI);
      point.x += (rng() - 0.5) * jitter * envelope;
      point.y += (rng() - 0.5) * jitter * envelope;
      point.z += (rng() - 0.5) * jitter * envelope;
    }
    points[i * 3] = point.x;
    points[i * 3 + 1] = point.y;
    points[i * 3 + 2] = point.z;
  }
  return points;
}

/**
 * A hét színkódolt neurális fürt: szerves, kúpszerű pontfelhők a mag körül,
 * k-legközelebbi szomszédos helyi hálóval, a magból induló fényes
 * indákkal és a szomszédos fürtök közti hosszú hidakkal.
 */
export class NeuralClusters {
  constructor(catalog, rng) {
    this.group = new THREE.Group();
    this.clusters = catalog.map((definition, index) => this.#buildCluster(definition, index, rng));
    this.bridgePaths = [];
    this.#buildTendrils(rng);
    this.#buildBridges(rng);
  }

  get pointsObjects() {
    return this.clusters.map((cluster) => cluster.points);
  }

  #buildCluster(definition, index, rng) {
    const count = 180 + Math.floor(rng() * 101);
    const direction = new THREE.Vector3(...definition.direction).normalize();
    const helper = Math.abs(direction.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const axisU = new THREE.Vector3().crossVectors(direction, helper).normalize();
    const axisV = new THREE.Vector3().crossVectors(direction, axisU).normalize();
    const bend = new THREE.Vector3()
      .addScaledVector(axisU, randomRange(rng, -9, 9))
      .addScaledVector(axisV, randomRange(rng, -9, 9));
    const phase = rng() * Math.PI * 2;
    const length = definition.length;

    const spinePoint = (t, out) =>
      out
        .copy(direction)
        .multiplyScalar(CORE_OFFSET + t * length)
        .addScaledVector(bend, Math.sin(t * Math.PI * 0.9))
        .addScaledVector(axisU, Math.sin(t * 5 + phase) * 2.2)
        .addScaledVector(axisV, Math.cos(t * 4 + phase) * 2.2);

    const colorA = new THREE.Color(definition.colors[0]);
    const colorB = new THREE.Color(definition.colors[1]);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const alphas = new Float32Array(count);
    const progress = new Float32Array(count);
    const hubs = [];
    const point = new THREE.Vector3();
    const color = new THREE.Color();

    for (let i = 0; i < count; i += 1) {
      // pow > 1: a pontok sűrűbbek a mag közelében, a csúcs felé ritkulnak.
      const t = Math.pow(rng(), 1.35);
      progress[i] = t;
      spinePoint(t, point);

      const spread = 2.6 + t * 11 + t * t * 18;
      const radius = Math.abs(gaussian(rng)) * spread * 0.62;
      const angle = rng() * Math.PI * 2;
      const lobe = 1 + 0.35 * Math.sin(angle * 3 + phase + t * 4);
      point
        .addScaledVector(axisU, Math.cos(angle) * radius * lobe)
        .addScaledVector(axisV, Math.sin(angle) * radius * lobe);
      point.x += Math.sin(point.y * 0.11 + phase) * 1.4;
      point.y += Math.sin(point.z * 0.09 + phase * 1.3) * 1.4;
      point.z += Math.sin(point.x * 0.1 + phase * 0.7) * 1.4;
      positions[i * 3] = point.x;
      positions[i * 3 + 1] = point.y;
      positions[i * 3 + 2] = point.z;

      const isHub = rng() < 0.045 && t > 0.08;
      color.copy(colorA).lerp(colorB, clamp01(t + (rng() - 0.5) * 0.5));
      color.lerp(CORE_WARM, Math.pow(1 - t, 3) * 0.45);
      color.multiplyScalar(isHub ? 1.35 : randomRange(rng, 0.5, 1.1));
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;

      sizes[i] = isHub ? randomRange(rng, 2.2, 3.6) : 0.45 + Math.pow(rng(), 3) * 1.4;
      phases[i] = rng();
      alphas[i] = 1;
      if (isHub) hubs.push(i);
    }

    // Minden fürtnek legyen elég csomópontja az indák fogadásához.
    for (let guard = 0; hubs.length < MIN_HUBS && guard < 500; guard += 1) {
      const candidate = Math.floor(rng() * count);
      if (progress[candidate] < 0.15 || progress[candidate] > 0.85 || hubs.includes(candidate)) continue;
      hubs.push(candidate);
      sizes[candidate] = randomRange(rng, 2.1, 3.2);
      colors[candidate * 3] *= 1.35;
      colors[candidate * 3 + 1] *= 1.35;
      colors[candidate * 3 + 2] *= 1.35;
    }

    const material = createPointMaterial({ twinkle: 0.3, opacity: 1 });
    const points = new THREE.Points(createPointGeometry({ positions, colors, sizes, phases, alphas }), material);
    points.userData.clusterIndex = index;
    this.group.add(points);

    const cluster = {
      definition,
      index,
      count,
      direction,
      colorA,
      colorB,
      positions,
      colors,
      progress,
      hubs,
      material,
      points,
      anchor: spinePoint(0.8, new THREE.Vector3()),
      focusPoint: spinePoint(0.62, new THREE.Vector3()),
      localPaths: [],
      tendrilPaths: [],
      boost: 0,
      targetBoost: 0,
      activity: 1,
      targetActivity: 1,
      veil: 1,
      targetVeil: 1,
    };
    this.#buildLocalMesh(cluster);
    return cluster;
  }

  #buildLocalMesh(cluster) {
    const { count, positions, colors } = cluster;
    const seen = new Set();
    const edges = [];
    const best = new Array(NEIGHBOURS);
    const maxSq = NEIGHBOUR_MAX_DISTANCE * NEIGHBOUR_MAX_DISTANCE;

    for (let i = 0; i < count; i += 1) {
      best.fill(null);
      const ix = positions[i * 3];
      const iy = positions[i * 3 + 1];
      const iz = positions[i * 3 + 2];
      for (let j = 0; j < count; j += 1) {
        if (j === i) continue;
        const dx = positions[j * 3] - ix;
        const dy = positions[j * 3 + 1] - iy;
        const dz = positions[j * 3 + 2] - iz;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq > maxSq) continue;
        for (let k = 0; k < NEIGHBOURS; k += 1) {
          if (best[k] === null || distSq < best[k].distSq) {
            best.splice(k, 0, { j, distSq });
            best.length = NEIGHBOURS;
            break;
          }
        }
      }
      for (const entry of best) {
        if (!entry) continue;
        const a = Math.min(i, entry.j);
        const b = Math.max(i, entry.j);
        const key = a * count + b;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push(a, b);
      }
    }

    const edgeCount = edges.length / 2;
    const linePositions = new Float32Array(edgeCount * 6);
    const lineColors = new Float32Array(edgeCount * 6);
    for (let e = 0; e < edgeCount; e += 1) {
      for (let k = 0; k < 2; k += 1) {
        const node = edges[e * 2 + k];
        linePositions.set(positions.subarray(node * 3, node * 3 + 3), e * 6 + k * 3);
        lineColors[e * 6 + k * 3] = colors[node * 3] * 0.75;
        lineColors[e * 6 + k * 3 + 1] = colors[node * 3 + 1] * 0.75;
        lineColors[e * 6 + k * 3 + 2] = colors[node * 3 + 2] * 0.75;
      }
      const points = linePositions.slice(e * 6, e * 6 + 6);
      cluster.localPaths.push(
        new SignalPath(points, {
          clusterIndex: cluster.index,
          kind: 'local',
          startColor: cluster.colorA,
          endColor: cluster.colorB,
        }),
      );
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(lineColors, 3));
    cluster.localMaterial = lineMaterial(0.24);
    cluster.localMaterial.userData.baseOpacity = 0.24;
    cluster.localLines = new THREE.LineSegments(geometry, cluster.localMaterial);
    this.group.add(cluster.localLines);
  }

  #buildTendrils(rng) {
    const start = new THREE.Vector3();
    const end = new THREE.Vector3();
    const control = new THREE.Vector3();
    const jitter = new THREE.Vector3();

    for (const cluster of this.clusters) {
      const polylines = [];
      const targets = cluster.hubs.slice(0, 7);
      // A hubokon túl néhány gerinc menti pont is kap indát, hogy a mag és
      // a fürt közötti tér ne legyen üres.
      for (let extra = 0; extra < 3; extra += 1) {
        const candidate = Math.floor(rng() * cluster.count);
        if (cluster.progress[candidate] < 0.45) targets.push(candidate);
      }

      for (const node of targets) {
        end.fromArray(cluster.positions, node * 3);
        start.copy(end).normalize().multiplyScalar(randomRange(rng, 0.8, 2));
        jitter.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(end.length() * 0.22);
        control.copy(end).multiplyScalar(0.45).add(jitter);
        const points = sampleCurve(start, control, end, TENDRIL_SAMPLES, 0.6, rng);
        polylines.push(points);
        cluster.tendrilPaths.push(
          new SignalPath(points, {
            clusterIndex: cluster.index,
            kind: 'tendril',
            startColor: CORE_WARM,
            endColor: cluster.colorA,
          }),
        );
      }

      const geometry = lineSegmentsFromPolylines(polylines, (_, t, out) => {
        out.copy(CORE_WARM).multiplyScalar(1.25).lerp(cluster.colorA, Math.pow(t, 0.7));
        out.multiplyScalar(1 - t * 0.35);
      });
      cluster.tendrilMaterial = lineMaterial(0.5);
      cluster.tendrilMaterial.userData.baseOpacity = 0.5;
      cluster.tendrilLines = new THREE.LineSegments(geometry, cluster.tendrilMaterial);
      this.group.add(cluster.tendrilLines);
    }
  }

  #pickNode(cluster, rng, minT, maxT) {
    for (let guard = 0; guard < 400; guard += 1) {
      const candidate = Math.floor(rng() * cluster.count);
      const t = cluster.progress[candidate];
      if (t >= minT && t <= maxT) return candidate;
    }
    return cluster.hubs[0];
  }

  #buildBridges(rng) {
    const polylines = [];
    const pairs = [];
    const start = new THREE.Vector3();
    const end = new THREE.Vector3();
    const control = new THREE.Vector3();

    const total = this.clusters.length;
    for (let i = 0; i < total; i += 1) {
      const a = this.clusters[i];
      const b = this.clusters[(i + 1) % total];
      const bridgeCount = rng() < 0.5 ? 2 : 3;
      for (let k = 0; k < bridgeCount; k += 1) {
        start.fromArray(a.positions, this.#pickNode(a, rng, 0.3, 0.75) * 3);
        end.fromArray(b.positions, this.#pickNode(b, rng, 0.3, 0.75) * 3);
        control
          .copy(start)
          .add(end)
          .multiplyScalar(randomRange(rng, 0.25, 0.45))
          .add(new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(14));
        const points = sampleCurve(start, control, end, BRIDGE_SAMPLES, 0.8, rng);
        polylines.push(points);
        pairs.push([a, b]);
        this.bridgePaths.push(
          new SignalPath(points, { clusterIndex: i, kind: 'bridge', startColor: a.colorA, endColor: b.colorA }),
        );
      }
    }

    const geometry = lineSegmentsFromPolylines(polylines, (lineIndex, t, out) => {
      const [a, b] = pairs[lineIndex];
      out.copy(a.colorA).lerp(b.colorA, t).multiplyScalar(0.55 + Math.sin(t * Math.PI) * 0.15);
    });
    this.bridgeMaterial = lineMaterial(0.22);
    this.bridgeLines = new THREE.LineSegments(geometry, this.bridgeMaterial);
    this.group.add(this.bridgeLines);
  }

  /** @param {number|null} index kiemelt fürt (vagy null) */
  setHovered(index) {
    for (const cluster of this.clusters) cluster.targetBoost = cluster.index === index ? 1 : 0;
  }

  /** Rövid, kívülről indított fellobbanás (pl. parancs vagy kattintás után). */
  pulse(index, strength = 1) {
    const cluster = this.clusters[index];
    if (cluster) cluster.boost = Math.max(cluster.boost, strength);
  }

  /**
   * Fürt aktivitása 0..1: a „szunnyadó” (adat nélküli) fürt halvány,
   * kevesebb jel fut rajta; 1 = teljes fényerő.
   */
  setActivity(index, level) {
    const cluster = this.clusters[index];
    if (cluster) cluster.targetActivity = Math.min(1, Math.max(0, level));
  }

  /** Átmeneti fátyol 0..1 (pl. a boosting-erdő mögött a fürt visszahúzódik). */
  setVeil(index, level) {
    for (const cluster of this.clusters) cluster.targetVeil = cluster.index === index ? level : 1;
  }

  setPointScale(scale) {
    for (const cluster of this.clusters) cluster.material.uniforms.uScale.value = scale;
  }

  /**
   * Szóródás 0..1 (negatív érték: enyhe összehúzódás a rugós visszatérésnél).
   * A pontok kirepülnek, a hálózat vonalai közben elhalványulnak.
   */
  setScatter(amount) {
    this.scatter = amount;
    for (const cluster of this.clusters) cluster.material.uniforms.uScatter.value = amount;
  }

  update(time, dt) {
    const ease = 1 - Math.exp(-dt * 6);
    const slowEase = 1 - Math.exp(-dt * 1.8);
    for (const cluster of this.clusters) {
      cluster.boost += (cluster.targetBoost - cluster.boost) * ease;
      cluster.activity += (cluster.targetActivity - cluster.activity) * slowEase;
      cluster.veil += (cluster.targetVeil - cluster.veil) * slowEase;
      const boost = cluster.boost;
      const presence = (0.18 + 0.82 * cluster.activity) * cluster.veil;
      cluster.material.uniforms.uTime.value = time;
      cluster.material.uniforms.uBoost.value = boost;
      cluster.material.uniforms.uOpacity.value = presence;
      const lineFade = 1 - Math.min(1, Math.abs(this.scatter ?? 0));
      cluster.localMaterial.opacity = cluster.localMaterial.userData.baseOpacity * presence * (1 + boost * 1.4) * lineFade;
      cluster.tendrilMaterial.opacity = Math.min(1, cluster.tendrilMaterial.userData.baseOpacity * presence * (1 + boost * 0.9)) * lineFade;
    }
  }
}
