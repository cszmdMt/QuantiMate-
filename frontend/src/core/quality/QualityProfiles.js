/**
 * Látványminőségi szintek (Strategy): minden szint egy megváltoztathatatlan
 * profil, amely megmondja a jelenetnek és a felületnek, mely effektek futhatnak.
 * A fogyasztók soha nem a szint nevét vizsgálják, hanem a profil képességeit,
 * így új szint felvétele nem igényel máshol elágazást.
 */

/** @typedef {'ultra'|'normal'|'eco'} QualityTier */

/**
 * @typedef {object} QualityProfile
 * @property {QualityTier} tier
 * @property {string} label           a felületen megjelenő név
 * @property {number} pixelRatioCap   a vászon legnagyobb képpont-sűrűsége
 * @property {boolean} bloom          ragyogás-utófeldolgozás
 * @property {number} bloomStrength   a ragyogás alaperőssége
 * @property {boolean} warp           radiális elmosás és színszétválás oldalváltáskor
 * @property {boolean} grain          finom filmszemcse a jeleneten
 * @property {boolean} glassRefraction valódi fénytörés a paneleken (drága)
 * @property {boolean} pointerEffects kurzorkövető fény, döntés, mágneses gombok
 * @property {boolean} dataStages     önálló 3D adatnézetek a lapokon
 * @property {number} dataStagePixelRatio az adatnézetek képpont-sűrűsége
 * @property {boolean} throttleBackground az adatnézet alatt a háttér lassabban renderel
 * @property {number} ambientFps      a háttér képkockasebessége adatnézet mellett (0 = korlátlan)
 */

function profile(definition) {
  return Object.freeze(definition);
}

export const QUALITY_PROFILES = Object.freeze({
  ultra: profile({
    tier: 'ultra',
    label: 'ULTRA',
    pixelRatioCap: 2,
    bloom: true,
    bloomStrength: 0.85,
    warp: true,
    grain: true,
    glassRefraction: true,
    pointerEffects: true,
    dataStages: true,
    dataStagePixelRatio: 2,
    throttleBackground: false,
    ambientFps: 0,
  }),
  normal: profile({
    tier: 'normal',
    label: 'NORMÁL',
    pixelRatioCap: 1.5,
    bloom: true,
    bloomStrength: 0.75,
    warp: true,
    grain: false,
    glassRefraction: false,
    pointerEffects: true,
    dataStages: true,
    dataStagePixelRatio: 1.5,
    throttleBackground: true,
    ambientFps: 30,
  }),
  eco: profile({
    tier: 'eco',
    label: 'TAKARÉKOS',
    pixelRatioCap: 1,
    bloom: false,
    bloomStrength: 0,
    warp: false,
    grain: false,
    glassRefraction: false,
    pointerEffects: false,
    dataStages: true,
    dataStagePixelRatio: 1,
    throttleBackground: true,
    ambientFps: 20,
  }),
});

/** A szintek a legerősebbtől a legtakarékosabbig (a visszaléptetés sorrendje). */
export const QUALITY_ORDER = Object.freeze(['ultra', 'normal', 'eco']);

export function isQualityTier(value) {
  return QUALITY_ORDER.includes(value);
}

/** @param {QualityTier} tier */
export function qualityProfile(tier) {
  return QUALITY_PROFILES[tier] ?? QUALITY_PROFILES.normal;
}

/** Egy szinttel takarékosabb szint (a legalsónál önmaga). */
export function lowerTier(tier) {
  const index = QUALITY_ORDER.indexOf(tier);
  if (index < 0) return 'normal';
  return QUALITY_ORDER[Math.min(QUALITY_ORDER.length - 1, index + 1)];
}

/**
 * Csökkentett mozgás esetén a profil mozgásos effektjei kikapcsolnak
 * (warp, mutató-effektek), a többi képesség megmarad.
 * @param {QualityProfile} base
 */
export function withReducedMotion(base) {
  if (!base.warp && !base.pointerEffects) return base;
  return Object.freeze({ ...base, warp: false, pointerEffects: false });
}
