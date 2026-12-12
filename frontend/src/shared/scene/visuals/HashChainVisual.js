import * as THREE from 'three';
import { Easing } from '../../../core/motion/Easing.js';
import { formatPrice } from '../../../domain/policies/Formatters.js';
import { createRadialGlowTexture } from '../glowTextures.js';
import { DataVisual } from '../stage/DataVisual.js';
import { hashChainLayout, integrityPulsePath, shortHash } from './hashChainLayout.js';

const BLOCK_SIZE = 1.9;
const GHOST_BLOCKS = 24;
const PULSE_SECONDS = 4.5;
const PULSE_REST = 1.6;
const DOCK_DELAY = 0.7;
const DOCK_SECONDS = 1.3;

const TONE_COLORS = {
  live: new THREE.Color('#38bdf8'),
  catchup: new THREE.Color('#a78bfa'),
  backfill: new THREE.Color('#475569'),
};
const OUTCOME_COLORS = {
  inside: new THREE.Color('#4ade80'),
  outside: new THREE.Color('#fb7185'),
};
const INTACT = new THREE.Color('#4ade80');
const BROKEN = new THREE.Color('#f43f5e');

/**
 * 2.3 — A napló SHA-256 hash-lánca térben: minden nap egy blokk, a blokkokat
 * fénycsatorna köti össze, a csatornákon adatcsomagok futnak. Ellenőrző impulzus
 * fut végig a láncon (zölden, ha ép; pirosan megáll a törésnél), és a legutóbbi
 * blokk „becsatlakozik” a lánc végére. Adat nélkül csak a lánc szelleme látszik.
 *
 * Adat: `{ entries: LedgerEntry[], brokenIndex: number|null }`.
 */
export class HashChainVisual extends DataVisual {
  build(data) {
    const entries = data?.entries ?? [];
    const ghost = this.dormant || entries.length === 0;
    const sources = ghost ? Array.from({ length: GHOST_BLOCKS }, () => ({ mode: 'backfill', insideBand: null })) : entries;
    this.entries = ghost ? [] : entries;
    this.blocks = hashChainLayout(sources, { brokenIndex: ghost ? null : data.brokenIndex ?? null });
    this.pulsePath = integrityPulsePath(this.blocks.length, ghost ? null : data.brokenIndex ?? null);
    this.ghost = ghost;
    this.flash = new Float32Array(this.blocks.length);
    this.dock = ghost || this.reducedMotion ? null : { elapsed: 0 };

    this.#buildBlocks();
    this.#buildEdges();
    this.#buildLinks();
    if (!ghost) {
      this.#buildOutcomeMarkers();
      this.#buildPulse();
    }
  }

  #baseColor(block) {
    if (this.ghost) return TONE_COLORS.backfill.clone().multiplyScalar(0.55);
    if (block.broken) return BROKEN.clone().multiplyScalar(0.7);
    return TONE_COLORS[block.tone].clone();
  }

  #buildBlocks() {
    const geometry = new THREE.BoxGeometry(BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE);
    const material = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: this.ghost ? 0.06 : 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.blockMesh = new THREE.InstancedMesh(geometry, material, this.blocks.length);
    this.matrix = new THREE.Matrix4();
    this.colorScratch = new THREE.Color();
    this.blocks.forEach((block, i) => {
      this.#placeBlock(i, block.position);
      this.blockMesh.setColorAt(i, this.#baseColor(block));
    });
    this.blockMesh.instanceColor.needsUpdate = true;
    this.group.add(this.blockMesh);
    this.pickables.push(this.blockMesh);
  }

  #placeBlock(i, [x, y, z], scale = 1) {
    this.matrix.makeRotationFromEuler(new THREE.Euler(i * 0.38, 0, 0));
    this.matrix.scale(new THREE.Vector3(scale, scale, scale));
    this.matrix.setPosition(x, y, z);
    this.blockMesh.setMatrixAt(i, this.matrix);
  }

  /** A blokkok élei egyetlen vonalgeometriában (blokkonként saját szín). */
  #buildEdges() {
    const template = new THREE.EdgesGeometry(new THREE.BoxGeometry(BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE));
    const base = template.getAttribute('position').array;
    template.dispose();
    const perBlock = base.length / 3;
    const positions = new Float32Array(this.blocks.length * base.length);
    const colors = new Float32Array(this.blocks.length * base.length);
    const rotation = new THREE.Matrix4();
    const vertex = new THREE.Vector3();
    this.blocks.forEach((block, b) => {
      rotation.makeRotationFromEuler(new THREE.Euler(b * 0.38, 0, 0));
      const color = this.#baseColor(block).multiplyScalar(this.ghost ? 1 : 1.6);
      for (let v = 0; v < perBlock; v += 1) {
        vertex.fromArray(base, v * 3).applyMatrix4(rotation);
        const k = (b * perBlock + v) * 3;
        positions[k] = vertex.x + block.position[0];
        positions[k + 1] = vertex.y + block.position[1];
        positions[k + 2] = vertex.z + block.position[2];
        colors[k] = color.r;
        colors[k + 1] = color.g;
        colors[k + 2] = color.b;
      }
    });
    this.edgeVerticesPerBlock = perBlock;
    this.edgeBase = positions.slice();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.edges = new THREE.LineSegments(
      geometry,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: this.ghost ? 0.35 : 0.85, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.group.add(this.edges);
  }

  /** Fénycsatornák a szomszédos blokkok között, rajtuk futó adatcsomagokkal. */
  #buildLinks() {
    const count = Math.max(0, this.blocks.length - 1);
    const positions = new Float32Array(count * 6);
    const colors = new Float32Array(count * 6);
    for (let i = 0; i < count; i += 1) {
      positions.set(this.blocks[i].position, i * 6);
      positions.set(this.blocks[i + 1].position, i * 6 + 3);
      const a = this.#baseColor(this.blocks[i]);
      const b = this.#baseColor(this.blocks[i + 1]);
      colors.set([a.r, a.g, a.b, b.r, b.g, b.b], i * 6);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.links = new THREE.LineSegments(
      geometry,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: this.ghost ? 0.25 : 0.55, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.group.add(this.links);

    this.packetPositions = new Float32Array(count * 3);
    const packetGeometry = new THREE.BufferGeometry();
    packetGeometry.setAttribute('position', new THREE.BufferAttribute(this.packetPositions, 3));
    this.packets = new THREE.Points(
      packetGeometry,
      new THREE.PointsMaterial({ color: '#bae6fd', size: 0.45, transparent: true, opacity: this.ghost ? 0.25 : 0.9, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.group.add(this.packets);
  }

  /** Kis jelzőfény a blokk fölött: a realizált ár a sávon belül (zöld) vagy kívül (piros). */
  #buildOutcomeMarkers() {
    const realized = this.blocks.filter((block) => block.outcome !== 'pending');
    const positions = new Float32Array(realized.length * 3);
    const colors = new Float32Array(realized.length * 3);
    realized.forEach((block, i) => {
      const [x, y, z] = block.position;
      positions.set([x, y + BLOCK_SIZE * 0.95, z], i * 3);
      const color = OUTCOME_COLORS[block.outcome];
      colors.set([color.r, color.g, color.b], i * 3);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.markers = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ vertexColors: true, size: 0.5, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.group.add(this.markers);
  }

  #buildPulse() {
    const texture = createRadialGlowTexture([
      [0, 'rgba(255,255,255,1)'],
      [0.25, 'rgba(255,255,255,0.55)'],
      [1, 'rgba(255,255,255,0)'],
    ], 128);
    this.pulseColor = this.pulsePath.intact ? INTACT : BROKEN;
    this.pulse = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texture, color: this.pulseColor, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.pulse.scale.set(7, 7, 1);
    this.pulseClock = this.reducedMotion ? PULSE_SECONDS : 0;
    this.group.add(this.pulse);
  }

  framing() {
    const length = Math.max(this.blocks.length, 8) * 3.4;
    // Ferdén, a lánc vége (a legfrissebb blokk) felől: a régebbi blokkok a mélybe futnak.
    const distance = Math.max(34, length * 0.34);
    return {
      position: new THREE.Vector3(length * 0.32, distance * 0.3, distance * 0.95),
      target: new THREE.Vector3(length * 0.08, 0, 0),
      minDistance: 12,
      maxDistance: length * 1.2,
    };
  }

  describe(hit) {
    const entry = this.entries[hit.instanceId];
    const block = this.blocks[hit.instanceId];
    if (!entry || !block) return null;
    const outcome = { inside: 'a sávon belül zárt', outside: 'a sávon KÍVÜL zárt', pending: 'még nem realizálódott' }[block.outcome];
    return [
      `#${entry.record ?? '?'} · ${entry.originDate ?? '—'} → ${entry.targetDate ?? '—'} · ${entry.modeLabel}`,
      `hash ${shortHash(entry.hash)}`,
      `90 % sáv ${formatPrice(entry.lower)} – ${formatPrice(entry.upper)} · ${outcome}`,
      block.broken ? 'A LÁNC ITT MEGSZAKAD' : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  animate(time, dt) {
    this.#animatePackets(time);
    if (this.ghost) {
      this.edges.material.opacity = 0.25 + 0.1 * Math.sin(time * 1.4);
      return;
    }
    this.#animateDock(dt);
    this.#animatePulse(dt);
    this.#applyFlash(dt);
  }

  #animatePackets(time) {
    const count = this.blocks.length - 1;
    for (let i = 0; i < count; i += 1) {
      const t = (time * 0.35 + i * 0.137) % 1;
      const a = this.blocks[i].position;
      const b = this.blocks[i + 1].position;
      this.packetPositions[i * 3] = a[0] + (b[0] - a[0]) * t;
      this.packetPositions[i * 3 + 1] = a[1] + (b[1] - a[1]) * t;
      this.packetPositions[i * 3 + 2] = a[2] + (b[2] - a[2]) * t;
    }
    this.packets.geometry.getAttribute('position').needsUpdate = true;
  }

  /** A legutóbbi blokk távolról érkezik és a lánc végére „kattan”. */
  #animateDock(dt) {
    if (!this.dock) return;
    this.dock.elapsed += dt;
    const last = this.blocks.length - 1;
    const t = Easing.outBack(Math.max(0, (this.dock.elapsed - DOCK_DELAY) / DOCK_SECONDS));
    const [x, y, z] = this.blocks[last].position;
    const away = 1 - t;
    const position = [x + away * 26, y + away * 9, z - away * 6];
    this.#placeBlock(last, position, 0.6 + 0.4 * Math.min(1, t));
    this.blockMesh.instanceMatrix.needsUpdate = true;
    this.#offsetEdges(last, position[0] - x, position[1] - y, position[2] - z);
    if (this.dock.elapsed >= DOCK_DELAY + DOCK_SECONDS) {
      this.#offsetEdges(last, 0, 0, 0);
      this.flash[last] = 1.6;
      this.dock = null;
    }
  }

  #offsetEdges(block, dx, dy, dz) {
    const attribute = this.edges.geometry.getAttribute('position');
    const start = block * this.edgeVerticesPerBlock * 3;
    for (let k = 0; k < this.edgeVerticesPerBlock * 3; k += 3) {
      attribute.array[start + k] = this.edgeBase[start + k] + dx;
      attribute.array[start + k + 1] = this.edgeBase[start + k + 1] + dy;
      attribute.array[start + k + 2] = this.edgeBase[start + k + 2] + dz;
    }
    attribute.needsUpdate = true;
  }

  /** Az ellenőrző impulzus blokkról blokkra fut; törésnél ott villog, ahol megszakad. */
  #animatePulse(dt) {
    // Csökkentett mozgásnál az impulzus nyugodtan áll a végponton (ép: a lánc végén, törés: a törésnél).
    if (this.reducedMotion) {
      this.pulse.position.fromArray(this.blocks[this.pulsePath.stopIndex].position);
      return;
    }
    this.pulseClock += dt;
    const { stopIndex, intact } = this.pulsePath;
    const travel = PULSE_SECONDS * ((stopIndex + 1) / Math.max(1, this.blocks.length));
    const cycle = travel + PULSE_REST;
    const local = this.pulseClock % cycle;
    const progress = Math.min(1, local / travel);
    const exact = progress * stopIndex;
    const from = Math.floor(exact);
    const to = Math.min(stopIndex, from + 1);
    const f = exact - from;
    const a = this.blocks[from].position;
    const b = this.blocks[to].position;
    this.pulse.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
    this.flash[from] = Math.max(this.flash[from], 0.9);

    const resting = local > travel;
    const blink = !intact && resting ? 0.5 + 0.5 * Math.sin(local * 14) : 1;
    this.pulse.material.opacity = resting ? (intact ? Math.max(0, 1 - (local - travel) / PULSE_REST) : blink) : 1;
    if (!intact && resting) this.flash[stopIndex] = Math.max(this.flash[stopIndex], blink * 1.4);
  }

  /** A blokkok felvillanása az impulzus nyomában lassan elhalványul. */
  #applyFlash(dt) {
    let dirty = false;
    for (let i = 0; i < this.flash.length; i += 1) {
      if (this.flash[i] <= 0.001) continue;
      this.flash[i] *= Math.exp(-dt * 3.2);
      const tint = this.pulsePath.intact || i !== this.pulsePath.stopIndex ? this.pulseColor : BROKEN;
      this.colorScratch.copy(this.#baseColor(this.blocks[i])).lerp(tint, Math.min(1, this.flash[i])).multiplyScalar(1 + this.flash[i]);
      this.blockMesh.setColorAt(i, this.colorScratch);
      dirty = true;
    }
    if (dirty) this.blockMesh.instanceColor.needsUpdate = true;
  }
}
