import * as THREE from 'three';

/**
 * Egy 3D adatnézet alaposztálya (Template Method). A `DataStage` hívja a
 * horgokat; a leszármazott csak azt írja meg, ami nála más:
 *
 *  - `build(data)`     — a jelenet felépítése az adatból (`null`: „alvó” állapot,
 *                        kitalált számok nélkül, csak a forma szelleme)
 *  - `animate(time, dt)` — képkockánkénti mozgás
 *  - `framing()`       — a kamera kezdőállása { position, target, distance? }
 *  - `describe(hit)`   — a kurzor alatti elem felirata (vagy null)
 *
 * Az erőforrások felszabadítása közös: minden, ami a `group` alá kerül, a
 * `dispose()`-ban felszabadul.
 */
export class DataVisual {
  constructor() {
    if (new.target === DataVisual) throw new TypeError('A DataVisual absztrakt: leszármazottat példányosíts.');
    this.group = new THREE.Group();
    /** A kurzorral kijelölhető objektumok (raycast célpontjai). */
    this.pickables = [];
    this.data = null;
    this.reducedMotion = false;
  }

  /** @param {*} data @param {{ reducedMotion?: boolean }} [context] */
  mount(data, { reducedMotion = false } = {}) {
    this.data = data ?? null;
    this.reducedMotion = reducedMotion;
    this.build(this.data);
    return this;
  }

  get dormant() {
    return this.data === null;
  }

  // ---- horgok (felülírandók) -------------------------------------------------

  // eslint-disable-next-line no-unused-vars
  build(data) {
    throw new Error(`${this.constructor.name}.build() nincs megvalósítva`);
  }

  // eslint-disable-next-line no-unused-vars
  animate(time, dt) {}

  framing() {
    return { position: new THREE.Vector3(0, 20, 90), target: new THREE.Vector3(0, 0, 0) };
  }

  // eslint-disable-next-line no-unused-vars
  describe(hit) {
    return null;
  }

  // ---- közös ------------------------------------------------------------------

  update(time, dt) {
    this.animate(time, dt);
  }

  dispose() {
    this.group.traverse((object) => {
      object.geometry?.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material) continue;
        material.map?.dispose();
        material.dispose();
      }
    });
    this.group.clear();
    this.pickables = [];
  }
}
