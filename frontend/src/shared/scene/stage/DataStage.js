import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EventBus } from '../../../core/events/EventBus.js';
import { Easing } from '../../../core/motion/Easing.js';

const IDLE_SPIN_DELAY_MS = 4000;
const INTRO_SECONDS = 1.6;

/**
 * Önálló, beágyazott 3D színpad egy lap adatnézetének (pl. hash-lánc,
 * valószínűségi alagút). Saját renderelő, kamera és körbeforgatás; csak akkor
 * renderel, ha látszik a képernyőn, és a minőségi profil szerinti felbontással.
 *
 * Események (`on`): `hover` { label: string|null, x, y } — a kurzor alatti elem
 * felirata a színpad saját koordinátáiban (a React-réteg buborékként mutatja).
 */
export class DataStage {
  #visible = true;
  #disposed = false;
  #intro = null;
  #lastInteraction = 0;
  #pointer = new THREE.Vector2();
  #pointerInside = false;
  #pointerDirty = false;
  #hoverLabel = null;

  /**
   * @param {HTMLElement} container
   * @param {{ pixelRatio?: number, reducedMotion?: boolean, autoRotate?: boolean }} [options]
   */
  constructor(container, { pixelRatio = 1.5, reducedMotion = false, autoRotate = true } = {}) {
    this.container = container;
    this.reducedMotion = reducedMotion;
    this.autoRotate = autoRotate && !reducedMotion;
    this.events = new EventBus();
    this.visual = null;
    this.clock = new THREE.Clock();
    this.time = 0;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatio));
    this.renderer.setClearColor(0x000000, 0);
    Object.assign(this.renderer.domElement.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none' });
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 4000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.06,
      enablePan: false,
      rotateSpeed: 0.6,
      zoomSpeed: 0.7,
      autoRotateSpeed: 0.35,
    });
    this.controls.addEventListener('start', this.#onControlStart);
    this.raycaster = new THREE.Raycaster();
    this.raycaster.params.Points.threshold = 1.2;
    this.raycaster.params.Line.threshold = 0.8;

    this.#bind();
    this.#resize();
    this.renderer.setAnimationLoop(() => this.#tick());
  }

  on(type, handler) {
    return this.events.subscribe(type, handler);
  }

  /** Új adatnézet: a régi felszabadul, a kamera filmszerűen az új keretezésére úszik. */
  setVisual(visual) {
    if (this.visual) {
      this.scene.remove(this.visual.group);
      this.visual.dispose();
    }
    this.visual = visual;
    if (!visual) return;
    this.scene.add(visual.group);
    const { position, target, minDistance, maxDistance } = visual.framing();
    this.controls.minDistance = minDistance ?? position.distanceTo(target) * 0.35;
    this.controls.maxDistance = maxDistance ?? position.distanceTo(target) * 2.2;
    // Bevezető: távolabbról és oldalról érkezik a kamera a végleges nézőpontba.
    const from = target.clone().add(position.clone().sub(target).multiplyScalar(1.7).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.5));
    this.controls.target.copy(target);
    if (this.reducedMotion) {
      this.camera.position.copy(position);
      this.#intro = null;
    } else {
      this.camera.position.copy(from);
      this.#intro = { from, to: position.clone(), elapsed: 0 };
    }
    this.#lastInteraction = performance.now();
  }

  #onControlStart = () => {
    this.#intro = null;
    this.controls.autoRotate = false;
    this.#lastInteraction = performance.now();
  };

  #bind() {
    const canvas = this.renderer.domElement;
    this.resizeObserver = new ResizeObserver(() => this.#resize());
    this.resizeObserver.observe(this.container);
    this.intersectionObserver = new IntersectionObserver(([entry]) => {
      this.#visible = entry.isIntersecting;
      if (this.#visible) this.clock.getDelta();
    });
    this.intersectionObserver.observe(this.container);
    this.onPointerMove = (event) => {
      const rect = canvas.getBoundingClientRect();
      this.#pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      this.#pointerInside = true;
      this.#pointerDirty = true;
    };
    this.onPointerLeave = () => {
      this.#pointerInside = false;
      this.#pointerDirty = true;
    };
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
  }

  #resize() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.size = { width, height };
  }

  #updateHover() {
    if (!this.#pointerDirty || !this.visual) return;
    this.#pointerDirty = false;
    let label = null;
    let x = 0;
    let y = 0;
    if (this.#pointerInside && this.visual.pickables.length > 0) {
      this.raycaster.setFromCamera(this.#pointer, this.camera);
      const hit = this.raycaster.intersectObjects(this.visual.pickables, false)[0];
      label = hit ? this.visual.describe(hit) : null;
      x = ((this.#pointer.x + 1) / 2) * this.size.width;
      y = ((1 - this.#pointer.y) / 2) * this.size.height;
    }
    this.renderer.domElement.style.cursor = label ? 'crosshair' : 'grab';
    if (label !== this.#hoverLabel || label) {
      this.#hoverLabel = label;
      this.events.publish('hover', { label, x, y });
    }
  }

  #tick() {
    if (this.#disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (!this.#visible) return;
    this.time += dt;

    if (this.#intro) {
      this.#intro.elapsed += dt;
      const t = Easing.outCubic(this.#intro.elapsed / INTRO_SECONDS);
      this.camera.position.lerpVectors(this.#intro.from, this.#intro.to, t);
      if (t >= 1) this.#intro = null;
    } else if (this.autoRotate && performance.now() - this.#lastInteraction > IDLE_SPIN_DELAY_MS) {
      this.controls.autoRotate = true;
    }
    this.controls.update(dt);
    this.visual?.update(this.time, dt);
    this.#updateHover();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.#disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.controls.removeEventListener('start', this.#onControlStart);
    this.controls.dispose();
    this.setVisual(null);
    this.events.clear();
    this.renderer.dispose();
    canvas.remove();
  }
}
