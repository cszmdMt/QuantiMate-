/**
 * A hash-lánc 3D elrendezése (tiszta függvény, three.js nélkül): a blokkok egy
 * vízszintes spirál mentén sorakoznak, időrendben balról jobbra.
 *
 * Blokkonként:
 *  - `position` [x, y, z]
 *  - `tone`: 'live' | 'catchup' | 'backfill' (a rögzítés módja — a visszamenőleges halványabb)
 *  - `outcome`: 'inside' | 'outside' | 'pending' (a realizált ár a 90 %-os sávban volt-e)
 *  - `broken`: a lánc ennél a blokknál (vagy előtte) szakad meg
 */

export const CHAIN_SPACING = 3.4;
export const CHAIN_RADIUS = 4.2;
const TWIST = 0.38;

/**
 * @param {{ mode?: string, isRealized?: boolean, insideBand?: boolean|null }[]} entries időrendben
 * @param {{ brokenIndex?: number|null }} [options]
 */
export function hashChainLayout(entries, { brokenIndex = null } = {}) {
  const count = entries.length;
  const offset = ((count - 1) * CHAIN_SPACING) / 2;
  return entries.map((entry, index) => {
    const angle = index * TWIST;
    return {
      index,
      position: [index * CHAIN_SPACING - offset, Math.sin(angle) * CHAIN_RADIUS, Math.cos(angle) * CHAIN_RADIUS],
      tone: ['live', 'catchup', 'backfill'].includes(entry.mode) ? entry.mode : 'backfill',
      outcome: entry.insideBand === true ? 'inside' : entry.insideBand === false ? 'outside' : 'pending',
      broken: brokenIndex !== null && index >= brokenIndex,
    };
  });
}

/**
 * Az ellenőrző impulzus útja: ép láncnál végigfut, törésnél a törés helyén áll meg.
 * @returns {{ stopIndex: number, intact: boolean }}
 */
export function integrityPulsePath(count, brokenIndex = null) {
  if (count === 0) return { stopIndex: 0, intact: true };
  if (brokenIndex === null || brokenIndex === undefined) return { stopIndex: count - 1, intact: true };
  return { stopIndex: Math.max(0, Math.min(count - 1, brokenIndex)), intact: false };
}

/** A hash rövid, olvasható alakja a feliratokhoz (eleje…vége). */
export function shortHash(hash, head = 10, tail = 6) {
  const value = String(hash ?? '');
  return value.length <= head + tail + 1 ? value : `${value.slice(0, head)}…${value.slice(-tail)}`;
}
