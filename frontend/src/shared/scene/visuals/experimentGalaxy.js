/**
 * Kísérleti galaxisok elrendezése (tiszta függvény, three.js nélkül).
 *
 * Sávonként (célváltozó × horizont) egy spirálgalaxis. Minden dátumpár minden
 * verzióhoz egy csillag:
 *  - a csillag a verzió saját spirálkarján ül, időrendben kifelé haladva
 *  - a középponttól mért távolsága a veszteség relatív eltérése a referenciától,
 *    (loss − ref) / |ref|: a referencia-gyűrűn belül = kisebb veszteség, jobb.
 *    Ez pozitív veszteségnél pontosan loss / ref − 1, és negatív értékű
 *    veszteségeknél (pl. log-likelihood alapú QLIKE) is értelmes marad.
 *  - ha egy sávban az eltérések aprók, a sugárirányú skála sávonként nyújtott
 *    (`stretch`), hogy a különbség látsszon; a gyűrű jelentése nem változik
 *  - a karok iránya stilizált; a sugár az egyetlen mért mennyiség
 */

export const GALAXY_RING = 9; // a referencia (arány = 1) sugara
export const GALAXY_SPACING = 27;
/** Ennyi galaxis fér egy sorba (a vászon széles és alacsony); több sáv esetén rács. */
export const GALAXY_COLUMNS = 6;
const RATIO_MIN = 0.15;
const RATIO_MAX = 2.6;
/** A sáv legnagyobb eltérése legalább ennyire távolodjon a gyűrűtől (a gyűrű sugarának arányában). */
const TARGET_SPREAD = 0.6;
const ARM_TURNS = 1.25;

/** A veszteség relatív eltérése a referenciától: (loss − ref) / |ref|; negatív = jobb. Ismeretlen → null. */
export function relativeLoss(loss, reference) {
  if (!Number.isFinite(loss) || !Number.isFinite(reference) || reference === 0) return null;
  return (loss - reference) / Math.abs(reference);
}

/** A sávonkénti sugárirányú nyújtás: legalább 1, és az apró eltéréseket láthatóvá teszi. */
export function radialStretch(relatives) {
  const spread = Math.max(0, ...relatives.map((value) => Math.abs(value)));
  return spread > 0 ? Math.max(1, TARGET_SPREAD / spread) : 1;
}

const clampRatio = (ratio) => Math.min(RATIO_MAX, Math.max(RATIO_MIN, ratio));

/** Determinisztikus, kis „vastagság” a galaxis síkjára merőlegesen (nem adat). */
const thickness = (i, v) => Math.sin(i * 12.9898 + v * 78.233) * 0.6;

/**
 * @param {{ key: string, title?: string, lossMetric?: string, pairs: { pairId: number, forecastDate: string,
 *   referenceLoss: number, losses: Record<string, number> }[] }[]} bands
 * @param {string[]} versions
 */
export function experimentGalaxies(bands, versions) {
  const columns = Math.min(GALAXY_COLUMNS, Math.max(1, bands.length));
  const rows = Math.ceil(bands.length / columns);
  return bands.map((band, b) => {
    const column = b % columns;
    const row = Math.floor(b / columns);
    const center = [
      (column - (columns - 1) / 2) * GALAXY_SPACING,
      0,
      (row - (rows - 1) / 2) * GALAXY_SPACING * 0.85,
    ];
    const count = band.pairs.length;
    const stars = [];
    const stretch = radialStretch(
      versions.flatMap((version) => band.pairs.map((pair) => relativeLoss(pair.losses?.[version], pair.referenceLoss))).filter((value) => value !== null),
    );
    versions.forEach((version, v) => {
      const armPhase = (v / Math.max(1, versions.length)) * Math.PI * 2;
      band.pairs.forEach((pair, i) => {
        const relative = relativeLoss(pair.losses?.[version], pair.referenceLoss);
        if (relative === null) return; // hiányzó érték: nincs csillag
        const scaled = 1 + relative * stretch;
        const radius = clampRatio(scaled) * GALAXY_RING;
        const angle = armPhase + (count > 1 ? i / (count - 1) : 0) * ARM_TURNS * Math.PI * 2;
        stars.push({
          version,
          pair,
          relative,
          beatsReference: relative < 0,
          clamped: scaled !== clampRatio(scaled),
          position: [center[0] + Math.cos(angle) * radius, thickness(i, v), center[2] + Math.sin(angle) * radius],
        });
      });
    });
    const wins = Object.fromEntries(
      versions.map((version) => {
        const own = stars.filter((s) => s.version === version);
        return [version, own.length ? own.filter((s) => s.beatsReference).length / own.length : null];
      }),
    );
    return { key: band.key, title: band.title ?? band.key, lossMetric: band.lossMetric ?? null, center, stars, wins, stretch };
  });
}
