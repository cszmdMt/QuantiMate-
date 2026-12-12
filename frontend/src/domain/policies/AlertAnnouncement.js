/**
 * Riasztások felolvasandó szövege (tiszta JS): rövid, magyar mondatok a
 * szabály nevéből és a szerver üzenetéből. Egyszerre legfeljebb `max`
 * riasztást olvas fel, a többit csak megszámolja — a felolvasás ne nyúljon
 * hosszúra. Üres listára `null` (nincs mit felolvasni).
 */
export const ANNOUNCE_MAX = 3;

const sentence = (text) => {
  const clean = String(text ?? '').trim();
  if (!clean) return '';
  return /[.!?…]$/.test(clean) ? clean : `${clean}.`;
};

/**
 * @param {{ rule: { definition: { label: string } }, message: string }[]} results
 * @param {{ max?: number }} [options]
 * @returns {string|null}
 */
export function alertAnnouncement(results, { max = ANNOUNCE_MAX } = {}) {
  if (!Array.isArray(results) || results.length === 0) return null;
  const lines = results.slice(0, max).map((result) => `${sentence(result.rule?.definition?.label)} ${sentence(result.message)}`.trim());
  const rest = results.length - max;
  if (rest > 0) lines.push(`További ${rest} riasztás az értesítési oldalon.`);
  return `QuantiMate riasztás. ${lines.join(' ')}`;
}
