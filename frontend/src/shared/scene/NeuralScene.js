import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { EventBus } from '../../core/events/EventBus.js';
import { NEUTRAL_MOOD, blendMood } from '../../domain/policies/SceneMood.js';
import { BoostingForest } from './BoostingForest.js';
import { CameraDirector } from './CameraDirector.js';
import { CoreSingularity } from './CoreSingularity.js';
import { createBackgroundTexture } from './glowTextures.js';
import { NeuralClusters } from './NeuralClusters.js';
import { WarpDirector } from './postfx/WarpDirector.js';
import { WarpPass } from './postfx/WarpPass.js';
import { computePointScale } from './pointMaterial.js';
import { createRng } from './random.js';
import { ShockwaveRings } from './ShockwaveRings.js';
import { Starfield } from './Starfield.js';
import { TickerConstellation } from './TickerConstellation.js';
import { Easing } from '../../core/motion/Easing.js';
import { Timeline } from '../../core/motion/Timeline.js';
import { SynapticPulses } from './SynapticPulses.js';

const FOV = 55;
const BLOOM = { strength: 0.85, radius: 0.55, threshold: 0.15 };
const CLICK_MAX_MOVE_PX = 6;
const CLICK_MAX_MS = 350;

/** Nyitó kameratávolság a képarány szerint (álló kijelzőn hátrébb). */
function homeDistanceFor(aspect) {
  if (aspect >= 1.3) return 172;
  if (aspect >= 1) return 190;
  return Math.min(330, 190 / Math.max(aspect, 0.45));
}

/**
 * A kezdőoldal 3D jelenetének homlokzata (Facade): összefogja a
 * renderelőt, az utófeldolgozást, a jelenetelemeket és a kamerát,
 * és egy kicsi, keretrendszer-független API-t ad a UI rétegnek.
 *
 * Módok: `landing` (teljes, interaktív) és `ambient` (az alkalmazás belső
 * oldalainak élő háttere: lassabb, nem forgatható, a kamera az aktuális
 * oldal fürtje körül kering).
 *
 * Események (`on(type, handler)`):
 *  - `frame`  { labels: [{x, y, scale, opacity, visible}], core: {x, y, visible},
 *               forest: [{key, label, x, y, visible}] }
 *  - `hover`  { index: number|null }
 *  - `focus`  { index: number|null }
 *  - `slow`   { downgraded: boolean } — tartós akadozás; a kezelő jelezheti, hogy
 *             a minőségi szint visszalépett (ekkor a felbontás nem csökken külön)
 *  - `quality` { tier } — új minőségi profil lépett életbe
 *
 * Ez a modul szándékosan nem ismeri a Reactet.
 */
export class NeuralScene {
  /**
   * @param {HTMLElement} container a vászon szülőeleme
   * @param {{ catalog: object[], reducedMotion?: boolean }} options
   */
  constructor(container, { catalog, reducedMotion = false }) {
    this.container = container;
    this.catalog = catalog;
    this.reducedMotion = reducedMotion;
    this.events = new EventBus();
    this.paused = false;
    this.mode = 'landing';
    this.time = 0;
    this.flare = 0;
    this.hovered = null;
    this.focusedIndex = null;
    this.pointer = new THREE.Vector2();
    this.pointerInside = false;
    this.pointerDirty = false;
    this.parallax = new THREE.Vector2();
    this.forest = null;
    this.viewShift = 0;
    this.viewShiftTarget = 0;
    this.frameStats = { elapsed: 0, frames: 0, downgraded: 0 };
    this.disposed = false;
    this.quality = { pixelRatioCap: 2, bloom: true, bloomStrength: BLOOM.strength, ambientFps: 0, throttleBackground: false };
    this.throttled = false;
    this.frameBudget = { pending: 0 };
    this.warp = new WarpDirector();
    this.baseGrain = 0;
    this.mood = { ...NEUTRAL_MOOD };
    this.moodTarget = NEUTRAL_MOOD;

    this.#createRenderer();
    this.#createScene();
    this.#createPostProcessing();
    this.#bindEvents();
    this.#resize();

    this.frameData = {
      labels: this.clusters.clusters.map(() => ({ x: 0, y: 0, scale: 1, opacity: 0, visible: false })),
      core: { x: 0, y: 0, visible: true },
      forest: [],
    };
    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this.#tick());
  }

  on(type, handler) {
    return this.events.subscribe(type, handler);
  }

  #createRenderer() {
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.pixelRatioCap = 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.pixelRatioCap));
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;
  }

  #createScene() {
    const rng = createRng(20260811);
    this.scene = new THREE.Scene();
    this.backgroundTexture = createBackgroundTexture();
    this.scene.background = this.backgroundTexture;

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 2000);
    this.director = new CameraDirector(this.camera, this.renderer.domElement);

    // A parallaxis a világot forgatja, nem a kamerát, így nem ütközik az
    // OrbitControls belső állapotával.
    this.world = new THREE.Group();
    this.scene.add(this.world);

    this.starfield = new Starfield(rng);
    this.scene.add(this.starfield.group);
    this.constellation = new TickerConstellation();
    this.scene.add(this.constellation.group);
    this.theme = null;
    this.themeTimeline = null;

    this.core = new CoreSingularity(rng);
    this.clusters = new NeuralClusters(this.catalog, rng);
    this.pulses = new SynapticPulses(this.clusters.clusters, this.clusters.bridgePaths, rng);
    this.shockwaves = new ShockwaveRings();
    this.world.add(this.clusters.group, this.pulses.points, this.core.group, this.shockwaves.group);

    this.raycaster = new THREE.Raycaster();
    this.raycaster.params.Points.threshold = 1.8;
    this.projected = new THREE.Vector3();
  }

  #createPostProcessing() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
    this.composer.addPass(this.bloom);
    this.warpPass = new WarpPass();
    this.composer.addPass(this.warpPass);
    this.composer.addPass(new OutputPass());
  }

  #bindEvents() {
    const canvas = this.renderer.domElement;
    this.resizeObserver = new ResizeObserver(() => this.#resize());
    this.resizeObserver.observe(this.container);

    this.handlePointerMove = (event) => {
      const rect = canvas.getBoundingClientRect();
      this.pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      this.pointerInside = true;
      this.pointerDirty = true;
    };
    this.handleWindowPointerMove = (event) => {
      this.parallax.set((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
    };
    this.handlePointerLeave = () => {
      this.pointerInside = false;
      this.pointerDirty = true;
    };
    this.handlePointerDown = (event) => {
      this.pressStart = { x: event.clientX, y: event.clientY, time: performance.now() };
    };
    this.handlePointerUp = (event) => {
      const start = this.pressStart;
      this.pressStart = null;
      if (!start) return;
      const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
      if (moved > CLICK_MAX_MOVE_PX || performance.now() - start.time > CLICK_MAX_MS) return;
      this.handlePointerMove(event);
      const hit = this.#pickCluster();
      if (hit !== null) this.focusCluster(hit);
      else if (this.focusedIndex !== null) this.resetView();
    };

    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerleave', this.handlePointerLeave);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointermove', this.handleWindowPointerMove);
  }

  #resize() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.composer.setSize(width, height);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.director.setHomeDistance(homeDistanceFor(this.camera.aspect));

    const scale = computePointScale(height * this.renderer.getPixelRatio(), FOV);
    this.pointScale = scale;
    this.forest?.setPointScale(scale);
    this.starfield.setPointScale(scale);
    this.constellation.setPointScale(scale);
    this.core.setPointScale(scale);
    this.clusters.setPointScale(scale);
    this.pulses.setPointScale(scale);
    this.viewport = { width, height };
  }

  #pickCluster() {
    if (!this.pointerInside) return null;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clusters.pointsObjects, false);
    return hits.length > 0 ? hits[0].object.userData.clusterIndex : null;
  }

  #updateHoverFromPointer() {
    if (!this.pointerDirty) return;
    this.pointerDirty = false;
    const hit = this.#pickCluster();
    this.renderer.domElement.style.cursor = hit !== null ? 'pointer' : 'grab';
    if (this.canvasHover !== hit) {
      this.canvasHover = hit;
      this.setHoveredCluster(hit);
    }
  }

  clusterIndex(id) {
    return this.catalog.findIndex((cluster) => cluster.id === id);
  }

  /** `landing` vagy `ambient` mód (lásd az osztály leírását). */
  setMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.director.setInteractive(mode === 'landing');
    if (mode === 'ambient') {
      this.setHoveredCluster(null);
      this.renderer.domElement.style.cursor = 'default';
    }
    this.events.publish('mode', { mode });
  }

  /**
   * Az ambient háttér fókusza: a kamera az adott fürt köré úszik és ott
   * lassan kering. Kis impulzuszápor jelzi a megérkezést.
   */
  focusClusterById(id, { distance = 78, duration = 2.2 } = {}) {
    const index = this.clusterIndex(id);
    const cluster = this.clusters.clusters[index];
    if (!cluster) return Promise.resolve();
    // Már oda tartunk (pl. a Kezdés repülése után az útvonalváltás): csak a keringést igazítjuk.
    if (index === this.focusedIndex && this.director.focused) {
      this.director.setOrbit(this.mode === 'ambient' && !this.reducedMotion);
      return Promise.resolve();
    }
    this.focusedIndex = index;
    this.events.publish('focus', { index });
    this.pulses.burst([index], 0.5);
    this.clusters.pulse(index, 0.8);
    const point = this.world.localToWorld(cluster.focusPoint.clone());
    return this.director.focusOn(point, this.reducedMotion ? 0.01 : duration, {
      distance,
      orbit: this.mode === 'ambient' && !this.reducedMotion,
      lift: 0.18,
    });
  }

  /**
   * Egy fürt fókuszpontjának képernyőhelye: képpontban (bal felső sarokból)
   * és normalizálva a shaderek számára (0..1, bal alsó sarokból).
   * @returns {{ x: number, y: number, u: number, v: number, visible: boolean } | null}
   */
  projectClusterById(id) {
    const cluster = this.clusters.clusters[this.clusterIndex(id)];
    if (!cluster || !this.viewport) return null;
    const point = this.world.localToWorld(cluster.focusPoint.clone()).project(this.camera);
    const u = THREE.MathUtils.clamp(point.x * 0.5 + 0.5, 0, 1);
    const v = THREE.MathUtils.clamp(point.y * 0.5 + 0.5, 0, 1);
    return {
      x: u * this.viewport.width,
      y: (1 - v) * this.viewport.height,
      u,
      v,
      visible: point.z < 1,
    };
  }

  /**
   * Filmszerű utazás egy fürthöz oldalváltáskor: warp-ugrás a fürt jelenlegi
   * képernyőhelye felé, közben a kamera berepül, és impulzuszápor fut a fürtbe.
   * Ugyanahhoz a fürthöz nem indul újra (csak a keringés igazodik).
   */
  travelTo(id, { duration = 1.9 } = {}) {
    const index = this.clusterIndex(id);
    if (index < 0) return Promise.resolve();
    const alreadyThere = index === this.focusedIndex && this.director.focused;
    if (!alreadyThere && !this.reducedMotion) {
      const target = this.projectClusterById(id);
      this.flare = Math.max(this.flare, 0.6);
      this.warp.jump({ peak: 1, duration: duration * 0.7, aberration: 1.2, center: target ? { x: target.u, y: target.v } : undefined });
    }
    return this.focusClusterById(id, { duration });
  }

  /**
   * Tickertéma (lásd `domain/policies/TickerTheme.js`). Az első téma azonnal
   * érvényes; a váltásnál a fürtök részecskéi szétszóródnak, a háttérben az
   * új csillagkép áll össze, majd a részecskék rugósan visszatérnek.
   * @param {{ ticker: string, seed: number, accentSoft: string, nebula: string }} theme
   */
  setTheme(theme) {
    if (!theme || this.theme?.ticker === theme.ticker) return;
    const first = this.theme === null;
    this.theme = theme;
    if (first || this.reducedMotion) {
      this.constellation.setTheme(theme, { immediate: true });
      return;
    }
    const all = this.clusters.clusters.map((cluster) => cluster.index);
    this.themeTimeline = new Timeline()
      .track(0, 0.55, (p) => this.clusters.setScatter(p), { easing: Easing.outCubic })
      .cue(0.35, () => {
        this.constellation.setTheme(theme);
        this.flare = Math.max(this.flare, 0.9);
      })
      .track(0.55, 1.25, (p) => this.clusters.setScatter(1 - p), { easing: Easing.outBack })
      .cue(0.9, () => this.pulses.burst(all, 0.7));
  }

  /** Kihátrálás a teljes áttekintésre egy enyhe, középre tartó ugrással. */
  pullOut() {
    if (!this.reducedMotion) this.warp.jump({ peak: 0.55, duration: 1.2, aberration: 0.7 });
    return this.resetView();
  }

  /**
   * Boosting-erdő a megadott fürt előtt (vagy `null`-lal eltávolítja).
   * @param {{ clusterId: string, groves: { key, label, version, trees }[] } | null} spec
   */
  setForest(spec) {
    if (this.forest) {
      this.world.remove(this.forest.group);
      this.forest.dispose();
      this.forest = null;
      this.frameData.forest = [];
      this.clusters.setVeil(null, 1);
    }
    if (!spec || spec.groves.length === 0) return;
    const cluster = this.clusters.clusters[this.clusterIndex(spec.clusterId)];
    if (!cluster) return;
    const up = cluster.direction.clone().normalize();
    const side = new THREE.Vector3().crossVectors(up, new THREE.Vector3(0, 0, 1));
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    const forward = new THREE.Vector3().crossVectors(side, up).normalize();
    const origin = cluster.focusPoint.clone().addScaledVector(up, -5);
    this.forest = new BoostingForest({ groves: spec.groves, origin, up, side, forward });
    this.forest.setPointScale(this.pointScale);
    this.world.add(this.forest.group);
    this.frameData.forest = this.forest.anchors.map((anchor) => ({ key: anchor.key, label: anchor.label, x: 0, y: 0, visible: false }));
    this.clusters.setVeil(cluster.index, 0.4);
    this.#frameForest(origin, up, forward, side);
  }

  /** Szemből komponált nézet az erdőre: a sávok vízszintesen egymás mellett látszanak. */
  #frameForest(origin, up, forward, side) {
    const toWorld = (v) => this.world.localToWorld(v.clone());
    const center = toWorld(origin.clone().addScaledVector(up, 8.5));
    const worldUp = toWorld(up).sub(toWorld(new THREE.Vector3()));
    const worldForward = toWorld(forward).sub(toWorld(new THREE.Vector3()));
    // A teljes szélesség (6 sáv) és a magasság is férjen be, keskeny kijelzőn is.
    const halfWidth = 31;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const distance = Math.max(52, halfWidth / (tanHalf * Math.max(this.camera.aspect, 0.5)));
    const position = center.clone().addScaledVector(worldForward, distance).addScaledVector(worldUp, distance * 0.16);
    this.director.frameView(position, center, this.reducedMotion ? 0.01 : 2.2, {
      swayAxis: this.reducedMotion ? null : worldUp,
    });
  }

  /**
   * A nézet függőleges eltolása a képernyőmagasság arányában: pozitív érték
   * a fókuszpontot feljebb viszi (hogy a tartalom alatta elférjen).
   */
  setViewShift(fraction) {
    this.viewShiftTarget = fraction;
  }

  /** Fürt aktivitása 0..1 azonosító alapján (adat nélkül: szunnyadó). */
  setClusterActivity(id, level) {
    const index = this.clusterIndex(id);
    if (index >= 0) this.clusters.setActivity(index, level);
  }

  /** Kiemeli a fürtöt (vagy `null`-lal megszünteti a kiemelést). */
  setHoveredCluster(index) {
    if (this.hovered === index) return;
    this.hovered = index;
    this.clusters.setHovered(index);
    this.pulses.setHovered(index);
    this.events.publish('hover', { index });
  }

  /**
   * Előnézet (pl. a parancspalettából): a fürt kiemelve és felvillan, de a kamera
   * nem mozdul. `null` megszünteti az előnézetet.
   * @param {string|null} id
   */
  previewCluster(id) {
    const index = id ? this.clusterIndex(id) : -1;
    this.setHoveredCluster(index >= 0 ? index : null);
    if (index >= 0) this.clusters.pulse(index, 0.9);
  }

  /** Átúszik a fürtre, és impulzuszáport indít a mag felé. */
  focusCluster(index) {
    const cluster = this.clusters.clusters[index];
    if (!cluster) return Promise.resolve();
    this.focusedIndex = index;
    this.events.publish('focus', { index });
    this.pulses.burst([index], 0.8);
    this.clusters.pulse(index, 1.4);
    this.flare = Math.max(this.flare, 0.45);
    const point = this.world.localToWorld(cluster.focusPoint.clone());
    return this.director.focusOn(point, this.reducedMotion ? 0.01 : 1.6);
  }

  /** Vissza a teljes áttekintő nézetre. */
  resetView() {
    this.focusedIndex = null;
    this.events.publish('focus', { index: null });
    return this.director.reset(this.reducedMotion ? 0.01 : 1.8);
  }

  /**
   * „Gondolkodás”: a mag felvillan, és impulzuszápor indul a megadott
   * fürtök felé.
   */
  think(indices) {
    this.flare = Math.max(this.flare, 1.1);
    this.pulses.burst(indices, indices.length > 3 ? 0.65 : 1.1);
    for (const index of indices) this.clusters.pulse(index, 1.3);
  }

  /**
   * A „Kezdés” animáció: teljes impulzuszápor, majd folyamatos repülés a
   * cél-fürthöz — a belső oldal ugyanabban a térben „érkezik meg”.
   */
  launch(targetId = 'experiments') {
    const all = this.clusters.clusters.map((cluster) => cluster.index);
    this.flare = 1.6;
    this.pulses.burst(all, 1);
    for (const index of all) this.clusters.pulse(index, 1.5);
    if (!this.reducedMotion) {
      const target = this.projectClusterById(targetId);
      this.warp.jump({ peak: 1.35, duration: 1.6, aberration: 1.5, center: target ? { x: target.u, y: target.v } : undefined });
    }
    return this.focusClusterById(targetId, { duration: this.reducedMotion ? 0.3 : 1.7 });
  }

  /** A mag gyengéd felizzása (pl. a Kezdés gomb fölött). */
  setCoreAttention(active) {
    this.coreAttention = active;
  }

  setPaused(paused) {
    this.paused = paused;
  }

  #adaptQuality(dt) {
    const stats = this.frameStats;
    stats.elapsed += dt;
    stats.frames += 1;
    if (stats.elapsed < 2.5) return;
    const average = stats.elapsed / stats.frames;
    stats.elapsed = 0;
    stats.frames = 0;
    // Fojtott háttérnél a kihagyott képkockák nem akadozást jelentenek.
    if (this.throttled && this.quality.ambientFps > 0) return;
    if (average <= 1 / 40) return;
    // Tartósan 40 FPS alatt: előbb a minőségi szint lép vissza (ha automatikus),
    // végső tartalékként a felbontás csökken a profil korlátján belül.
    const handled = { downgraded: false };
    this.events.publish('slow', handled);
    if (handled.downgraded || stats.downgraded >= 2) return;
    stats.downgraded += 1;
    this.#applyPixelRatio(stats.downgraded === 1 ? 1.25 : 1);
  }

  #applyPixelRatio(cap) {
    this.pixelRatioCap = Math.min(cap, this.quality.pixelRatioCap);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.pixelRatioCap));
    this.#resize();
  }

  /**
   * Minőségi profil alkalmazása (lásd `core/quality/QualityProfiles.js`):
   * képpont-sűrűség, ragyogás és a háttér fojtásának mértéke.
   * @param {import('../../core/quality/QualityProfiles.js').QualityProfile} profile
   */
  applyQuality(profile) {
    this.quality = {
      pixelRatioCap: profile.pixelRatioCap,
      bloom: profile.bloom,
      bloomStrength: profile.bloomStrength,
      ambientFps: profile.ambientFps,
      throttleBackground: profile.throttleBackground,
    };
    this.bloom.enabled = profile.bloom;
    this.warp.setEnabled(profile.warp);
    this.baseGrain = profile.grain ? 0.05 : 0;
    this.warp.setGrain(this.baseGrain);
    this.frameStats.downgraded = 0;
    this.#applyPixelRatio(profile.pixelRatioCap);
    this.events.publish('quality', { tier: profile.tier });
  }

  /**
   * Riasztási lökéshullám egy fürtből: táguló fénygyűrűk, a fürt felvillan,
   * impulzuszápor indul belőle, és egy rövid, gyenge warp-rándulás a fürt
   * képernyőhelye felé. Csökkentett mozgásnál csak a felvillanás marad.
   * @param {string} id a fürt azonosítója (pl. 'ledger')
   */
  shockwave(id, { color = '#f43f5e' } = {}) {
    const index = this.clusterIndex(id);
    if (index < 0) return;
    this.clusters.pulse(index, 1.6);
    this.flare = Math.max(this.flare, 0.7);
    if (this.reducedMotion) return;
    const cluster = this.clusters.clusters[index];
    this.shockwaves.emit(cluster.focusPoint, { color });
    this.pulses.burst([index], 1.2);
    const target = this.projectClusterById(id);
    this.warp.jump({ peak: 0.35, duration: 0.7, aberration: 1.6, center: target ? { x: target.u, y: target.v } : undefined });
  }

  /**
   * A háttér hangulata (lásd `SceneMood`): a jelenet lassan átúszik az új
   * tempóra, ragyogásra és szemcsére. Csökkentett mozgásnál a tempó nem nő.
   * @param {{ tempo: number, glow: number, grain: number, unrest: number, tone: string }} mood
   */
  setMood(mood) {
    this.moodTarget = this.reducedMotion ? { ...mood, tempo: Math.min(1, mood.tempo) } : mood;
  }

  /**
   * Fojtás: amíg egy lap saját 3D adatnézete látszik, a háttér a profil szerinti
   * alacsonyabb képkockasebességgel renderel, hogy a GPU-t ne terhelje kétszer.
   * Több adatnézet is kérheti egyszerre (számláló); a visszaadott függvény engedi el.
   * @returns {() => void}
   */
  holdThrottle() {
    this.throttleHolds = (this.throttleHolds ?? 0) + 1;
    this.throttled = true;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.throttleHolds -= 1;
      this.throttled = this.throttleHolds > 0;
    };
  }

  #frameAllowed(dt) {
    const fps = this.throttled && this.quality.throttleBackground ? this.quality.ambientFps : 0;
    if (!fps) return dt;
    this.frameBudget.pending += dt;
    if (this.frameBudget.pending < 1 / fps) return 0;
    const elapsed = this.frameBudget.pending;
    this.frameBudget.pending = 0;
    return Math.min(elapsed, 0.1);
  }

  #projectLabels() {
    const { width, height } = this.viewport;
    const cameraPosition = this.camera.position;
    const projected = this.projected;
    const targetDistance = this.director.distanceToTarget;

    this.clusters.clusters.forEach((cluster, index) => {
      const label = this.frameData.labels[index];
      projected.copy(cluster.anchor);
      this.world.localToWorld(projected);
      const distance = projected.distanceTo(cameraPosition);
      projected.project(this.camera);
      label.visible = projected.z < 1 && Math.abs(projected.x) < 1.2 && Math.abs(projected.y) < 1.2;
      label.x = (projected.x * 0.5 + 0.5) * width;
      label.y = (-projected.y * 0.5 + 0.5) * height;
      label.scale = THREE.MathUtils.clamp(165 / distance, 0.72, 1.15);
      // A háló túloldalán (a fókuszpontnál messzebb) lévő címkék halványabbak.
      const depthFade = THREE.MathUtils.clamp(1 - (distance - targetDistance) / 90, 0.4, 1);
      label.opacity = label.visible ? depthFade : 0;
    });

    if (this.forest) {
      this.forest.anchors.forEach((anchor, index) => {
        const label = this.frameData.forest[index];
        projected.copy(anchor.position);
        this.world.localToWorld(projected);
        projected.project(this.camera);
        label.visible = projected.z < 1 && Math.abs(projected.x) < 1.1 && Math.abs(projected.y) < 1.1;
        label.x = (projected.x * 0.5 + 0.5) * width;
        label.y = (-projected.y * 0.5 + 0.5) * height;
      });
    }

    projected.set(0, 0, 0);
    this.world.localToWorld(projected);
    projected.project(this.camera);
    const core = this.frameData.core;
    core.visible = projected.z < 1;
    core.x = (projected.x * 0.5 + 0.5) * width;
    core.y = (-projected.y * 0.5 + 0.5) * height;
  }

  #applyViewShift(dt) {
    const previous = this.viewShift;
    this.viewShift += (this.viewShiftTarget - this.viewShift) * (1 - Math.exp(-dt * 3));
    if (Math.abs(this.viewShift) < 1e-4 && this.viewShiftTarget === 0) {
      if (previous !== 0) {
        this.viewShift = 0;
        this.camera.clearViewOffset();
      }
      return;
    }
    const { width, height } = this.viewport;
    this.camera.setViewOffset(width, height, 0, this.viewShift * height, width, height);
  }

  #tick() {
    if (this.disposed) return;
    const frameDt = this.#frameAllowed(Math.min(this.clock.getDelta(), 0.1));
    if (frameDt === 0) return;
    const dt = Math.min(frameDt, 0.05);
    this.#adaptQuality(dt);

    if (!this.paused) {
      // Az alkalmazás belső oldalain a háttér nyugodtabb tempóban él.
      this.mood = blendMood(this.mood, this.moodTarget, 1 - Math.exp(-dt * 0.8));
      const timeScale = (this.mode === 'ambient' ? 0.6 : 1) * this.mood.tempo;
      this.time += dt * timeScale;
      const attention = this.coreAttention ? 0.35 : 0;
      this.flare += (attention - this.flare) * (1 - Math.exp(-dt * (this.flare > attention ? 1.6 : 4)));
      this.starfield.update(this.time, dt);
      this.constellation.update(this.time, dt);
      if (this.themeTimeline) {
        this.themeTimeline.advance(dt);
        if (this.themeTimeline.finished) this.themeTimeline = null;
      }
      this.core.update(this.time, this.flare);
      this.clusters.update(this.time, dt);
      this.pulses.update(dt * timeScale);
      this.forest?.update(this.time, dt, this.reducedMotion);
      if (this.shockwaves.active) this.shockwaves.update(dt, this.camera);
    }

    const parallaxStrength = this.reducedMotion ? 0 : this.mode === 'ambient' ? 0.35 : 1;
    this.world.rotation.y += (this.parallax.x * 0.07 * parallaxStrength - this.world.rotation.y) * (1 - Math.exp(-dt * 2.5));
    this.world.rotation.x += (this.parallax.y * 0.045 * parallaxStrength - this.world.rotation.x) * (1 - Math.exp(-dt * 2.5));

    this.#applyViewShift(dt);
    this.director.update(dt);
    if (this.mode === 'landing') this.#updateHoverFromPointer();
    this.bloom.strength = this.quality.bloomStrength + this.flare * 0.32 + this.mood.glow;
    this.warp.setGrain(this.baseGrain + this.mood.grain);
    const warp = this.warp.update(dt);
    this.warpPass.setState({ ...warp, time: this.time, aspect: this.camera.aspect });

    this.composer.render(dt);
    this.#projectLabels();
    this.events.publish('frame', this.frameData);
  }

  dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointermove', this.handleWindowPointerMove);
    this.director.dispose();
    this.events.clear();
    this.forest?.dispose();
    this.shockwaves.dispose();
    this.constellation.dispose();

    this.scene.traverse((object) => {
      object.geometry?.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material) continue;
        material.map?.dispose();
        material.dispose();
      }
    });
    this.backgroundTexture.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    canvas.remove();
  }
}
