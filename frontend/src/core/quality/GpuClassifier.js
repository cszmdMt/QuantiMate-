/**
 * A grafikus kártya és a gép becsült erőssége alapján javasolt minőségi szint.
 * Tiszta függvények: a böngészőből kiolvasott adatokat a hívó adja át
 * (lásd `readGpuInfo`), így a döntés Node-ban is tesztelhető.
 */

/** Szoftveres renderelők: ezeken a 3D csak minimális szinten fusson. */
const SOFTWARE_RENDERERS = [/swiftshader/i, /llvmpipe/i, /software/i, /basic render driver/i, /microsoft basic/i];

/** Erős, dedikált kártyák (asztali és laptop GPU-k). */
const DISCRETE_GPUS = [
  /nvidia/i,
  /geforce/i,
  /quadro/i,
  /\brtx\b/i,
  /radeon\s*(rx|pro|vii)/i,
  /\brx\s*\d{3,4}/i,
  /intel.*\barc\b/i,
  /apple\s*m\d\s*(pro|max|ultra)/i,
];

/** Integrált kártyák: a normál szint még biztonságosan fut rajtuk. */
const INTEGRATED_GPUS = [/intel/i, /\buhd\b/i, /\biris\b/i, /radeon(\(tm\))?\s*graphics/i, /vega\s*\d+/i, /apple\s*m\d/i, /mali/i, /adreno/i];

/**
 * @param {{ renderer?: string|null, cores?: number|null, memoryGb?: number|null, webgl2?: boolean }} info
 * @returns {'ultra'|'normal'|'eco'}
 */
export function classifyGpu({ renderer = null, cores = null, memoryGb = null, webgl2 = true } = {}) {
  const name = String(renderer ?? '');
  if (!webgl2 || SOFTWARE_RENDERERS.some((pattern) => pattern.test(name))) return 'eco';
  const lowEndMachine = (Number.isFinite(cores) && cores <= 2) || (Number.isFinite(memoryGb) && memoryGb <= 2);
  if (lowEndMachine) return 'eco';
  if (DISCRETE_GPUS.some((pattern) => pattern.test(name))) return 'ultra';
  if (INTEGRATED_GPUS.some((pattern) => pattern.test(name))) return 'normal';
  // Ismeretlen kártya: a biztonságos középút.
  return 'normal';
}

/**
 * Kiolvassa a böngészőből a döntéshez szükséges adatokat. Egy rövid életű
 * vásznon kér WebGL-környezetet, majd azonnal elengedi.
 * @param {Document} doc
 * @param {Navigator} nav
 */
export function readGpuInfo(doc = globalThis.document, nav = globalThis.navigator) {
  const info = { renderer: null, cores: nav?.hardwareConcurrency ?? null, memoryGb: nav?.deviceMemory ?? null, webgl2: false };
  if (!doc?.createElement) return info;
  try {
    const canvas = doc.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    info.webgl2 = Boolean(gl);
    const context = gl ?? canvas.getContext('webgl');
    if (!context) return info;
    const debug = context.getExtension('WEBGL_debug_renderer_info');
    info.renderer = debug ? context.getParameter(debug.UNMASKED_RENDERER_WEBGL) : context.getParameter(context.RENDERER);
    context.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    // a böngésző megtagadta: ismeretlen kártyaként kezeljük
  }
  return info;
}
