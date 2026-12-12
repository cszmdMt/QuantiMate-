/**
 * Egyszerű, gyors fuzzy-illesztés a parancspalettához (tiszta JS).
 *
 * A lekérdezés betűinek sorrendben kell szerepelniük a szövegben. A pontszám
 * jutalmazza a szó eleji és az egymást követő találatokat, és bünteti a hézagokat.
 * Ékezet- és kisbetű-független („riasztas” → „Riasztások”).
 */

const normalize = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/**
 * @returns {{ score: number, indices: number[] } | null} null, ha nem illeszkedik
 */
export function fuzzyMatch(query, text) {
  const q = normalize(query).replace(/\s+/g, '');
  const t = normalize(text);
  if (!q) return { score: 0, indices: [] };
  const indices = [];
  let score = 0;
  let from = 0;
  let previous = -2;
  for (const char of q) {
    const index = t.indexOf(char, from);
    if (index < 0) return null;
    const wordStart = index === 0 || /[\s\-·/_]/.test(t[index - 1]);
    score += 1 + (wordStart ? 3 : 0) + (index === previous + 1 ? 2 : 0) - Math.min(3, (index - from) * 0.1);
    indices.push(index);
    previous = index;
    from = index + 1;
  }
  // a rövidebb, pontosabb címek előrébb kerüljenek
  return { score: score - t.length * 0.01, indices };
}
