import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const IDLE_DELAY_MS = 3500;
const AUTO_ROTATE_SPEED = 0.32;
const ORBIT_SPEED = 0.14;

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Filmszerű kameravezérlés: OrbitControls csillapítással, tétlenség után
 * lassú orbitális sodródás, valamint sima átúszás egy fürtre és vissza
 * az áttekintő nézetre. A felhasználói mozdulat bármikor átveszi az
 * irányítást, a sodródás pedig magától visszatér.
 */
export class CameraDirector {
  constructor(camera, domElement) {
    this.camera = camera;
    this.home = { position: new THREE.Vector3(0, 14, 175), target: new THREE.Vector3(0, 0, 0) };
    this.focused = false;
    this.orbiting = false;
    this.pendingOrbit = false;
    this.sway = null;
    this.tween = null;
    this.lastInteraction = performance.now();

    const controls = new OrbitControls(camera, domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.enablePan = false;
    controls.minDistance = 28;
    controls.maxDistance = 340;
    controls.rotateSpeed = 0.55;
    controls.zoomSpeed = 0.8;
    controls.autoRotateSpeed = AUTO_ROTATE_SPEED;
    controls.target.copy(this.home.target);
    this.controls = controls;

    camera.position.copy(this.home.position);
    camera.lookAt(this.home.target);

    this.onStart = () => {
      this.lastInteraction = performance.now();
      this.controls.autoRotate = false;
      this.orbiting = false;
      this.sway = null;
      this.#cancelTween();
    };
    this.onEnd = () => {
      this.lastInteraction = performance.now();
    };
    controls.addEventListener('start', this.onStart);
    controls.addEventListener('end', this.onEnd);
  }

  /** A képarányhoz igazított nyitó távolság: álló kijelzőn hátrébb lép. */
  setHomeDistance(distance) {
    const wasHome = !this.focused && !this.tween;
    const offset = this.home.position.clone().sub(this.home.target).setLength(distance);
    this.home.position.copy(this.home.target).add(offset);
    if (wasHome) {
      const current = this.camera.position.clone().sub(this.controls.target);
      this.camera.position.copy(this.controls.target).add(current.setLength(distance));
    }
  }

  get distanceToTarget() {
    return this.camera.position.distanceTo(this.controls.target);
  }

  /** Megszakított átúszás: az ígéretét is teljesítjük, hogy a várakozó kód ne akadjon el. */
  #cancelTween() {
    const pending = this.tween;
    this.tween = null;
    pending?.resolve?.();
  }

  #startTween(position, target, duration) {
    this.controls.autoRotate = false;
    this.#cancelTween();
    this.tween = {
      fromPosition: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      toPosition: position.clone(),
      toTarget: target.clone(),
      startedAt: performance.now(),
      duration,
    };
    return new Promise((resolve) => {
      this.tween.resolve = resolve;
    });
  }

  /** Felhasználói irányítás be/ki (az alkalmazás belső oldalain a háttér nem forgatható). */
  setInteractive(interactive) {
    this.controls.enabled = interactive;
  }

  /**
   * Átúszás egy fürtre: a kamera a fürt irányából, kissé fölülről
   * keretezi a szektort. `orbit` esetén a megérkezés után lassan körbejárja.
   */
  focusOn(worldPoint, duration = 1.6, { distance = 72, orbit = false, lift = 0.12 } = {}) {
    this.focused = true;
    this.orbiting = false;
    this.sway = null;
    const outward = worldPoint.clone().normalize();
    const viewAxis = this.camera.position.clone().sub(this.controls.target).normalize();
    const direction = outward.multiplyScalar(0.55).add(viewAxis.multiplyScalar(0.85)).normalize();
    direction.y += lift;
    const target = worldPoint.clone();
    const position = target.clone().add(direction.normalize().multiplyScalar(distance));
    this.pendingOrbit = orbit;
    return this.#startTween(position, target, duration).then(() => {
      this.orbiting = this.pendingOrbit && this.focused;
      this.pendingOrbit = false;
    });
  }

  /**
   * Komponált kameraállás (pl. a boosting-erdő szemből): átúszás a megadott
   * pozícióba, majd lassú ringatózás a `swayAxis` körül teljes keringés helyett.
   */
  frameView(position, target, duration = 2, { swayAxis = null, swayAngle = 0.22 } = {}) {
    this.focused = true;
    this.orbiting = false;
    this.pendingOrbit = false;
    this.sway = null;
    return this.#startTween(position, target, duration).then(() => {
      if (!swayAxis || !this.focused) return;
      this.sway = {
        axis: swayAxis.clone().normalize(),
        angle: swayAngle,
        offset: position.clone().sub(target),
        target: target.clone(),
        elapsed: 0,
      };
    });
  }

  /** Keringés be/ki a jelenlegi fókusz körül (futó átúszásnál a megérkezés után). */
  setOrbit(on) {
    if (this.sway) return;
    if (this.tween) this.pendingOrbit = on;
    else this.orbiting = on && this.focused;
  }

  /** Vissza a teljes galaktikus áttekintésre. */
  reset(duration = 1.8) {
    this.focused = false;
    this.orbiting = false;
    this.sway = null;
    this.lastInteraction = performance.now() - IDLE_DELAY_MS + 900;
    const viewAxis = this.camera.position.clone().sub(this.controls.target).setY(0);
    if (viewAxis.lengthSq() < 1e-6) viewAxis.set(0, 0, 1);
    const homeOffset = this.home.position.clone().sub(this.home.target);
    // A jelenlegi forgási szöget megtartva tér vissza, így nincs hirtelen fordulás.
    const horizontal = Math.hypot(homeOffset.x, homeOffset.z);
    viewAxis.setLength(horizontal);
    const position = this.home.target.clone().add(new THREE.Vector3(viewAxis.x, homeOffset.y, viewAxis.z));
    return this.#startTween(position, this.home.target, duration);
  }

  update(dt) {
    if (this.tween) {
      const tween = this.tween;
      // Falióra szerint: lassú gépen vagy visszafogott képkockasebességnél is
      // ugyanannyi ideig tart az átúszás (a képkockánkénti dt fel van ülve).
      const elapsed = (performance.now() - tween.startedAt) / 1000;
      const t = easeInOutCubic(Math.min(1, elapsed / tween.duration));
      this.camera.position.lerpVectors(tween.fromPosition, tween.toPosition, t);
      this.controls.target.lerpVectors(tween.fromTarget, tween.toTarget, t);
      if (elapsed >= tween.duration) {
        this.tween = null;
        tween.resolve?.();
      }
    } else if (this.sway) {
      const sway = this.sway;
      sway.elapsed += dt;
      const angle = Math.sin(sway.elapsed * 0.16) * sway.angle;
      this.controls.autoRotate = false;
      this.camera.position.copy(sway.target).add(sway.offset.clone().applyAxisAngle(sway.axis, angle));
    } else if (this.orbiting) {
      this.controls.autoRotateSpeed = ORBIT_SPEED;
      this.controls.autoRotate = true;
    } else if (!this.focused && performance.now() - this.lastInteraction > IDLE_DELAY_MS) {
      this.controls.autoRotateSpeed = AUTO_ROTATE_SPEED;
      this.controls.autoRotate = true;
    }
    this.controls.update(dt);
  }

  dispose() {
    this.controls.removeEventListener('start', this.onStart);
    this.controls.removeEventListener('end', this.onEnd);
    this.controls.dispose();
  }
}
