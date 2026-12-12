/**
 * Kísérleti galaxisok elrendezése (tiszta függvény, three.js nélkül).
 *
 * Sávonként (célváltozó × horizont) egy spirálgalaxis. Minden dátumpár minden
 * verzióhoz egy csillag:
 *  - a csillag a verzió saját spirálkarján ül, időrendben kifelé haladva
 *  - a középponttól mért távolsága a veszteség a referenciához képest
 *    (loss / reference_loss): a referencia-gyűrűn belül = a referenciánál jobb
 *  - a karok iránya stilizált; a sugár az egyetlen mért mennyiség
 */

export const GALAXY_RING = 9; // a referencia (arány = 1) sugara
export const GALAXY_SPACING = 34;
const RATIO_MIN = 0.15;
const RATIO_MAX = 2.6;
const ARM_TURNS = 1.25;

/** A veszteség-arány (a referenciához képest), a megjelenítéshez szorítva; ismeretlen → null. */
export function lossRatio(loss, reference) {
  if (!Number.isFinite(loss) || !Number.isFinite(reference) || reference <= 0) return null;
  return loss / reference;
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
  const offset = ((bands.length - 1) * GALAXY_SPACING) / 2;
  return bands.map((band, b) => {
    const center = [b * GALAXY_SPACING - offset, 0, 0];
    const count = band.pairs.length;
    const stars = [];
    versions.forEach((version, v) => {
      const armPhase = (v / Math.max(1, versions.length)) * Math.PI * 2;
      band.pairs.forEach((pair, i) => {
        const ratio = lossRatio(pair.losses?.[version], pair.referenceLoss);
        if (ratio === null) return; // hiányzó érték: nincs csillag
        const radius = clampRatio(ratio) * GALAXY_RING;
        const angle = armPhase + (count > 1 ? i / (count - 1) : 0) * ARM_TURNS * Math.PI * 2;
        stars.push({
          version,
          pair,
          ratio,
          beatsReference: ratio < 1,
          clamped: ratio !== clampRatio(ratio),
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
    return { key: band.key, title: band.title ?? band.key, lossMetric: band.lossMetric ?? null, center, stars, wins };
  });
}
