/**
 * Tickerenkénti látványtéma (Strategy-regiszter): akcentusszín, a háttér
 * ködének árnyalata és a saját „csillagkép” magja. A követett tickerek kézzel
 * hangolt témát kapnak; az ismeretlen ticker a nevéből determinisztikusan
 * számolt témát — így ugyanaz a részvény mindig ugyanúgy néz ki.
 *
 * Tiszta JS (nincs React / three.js): a színek CSS-hex formában vannak.
 */

/** @typedef {{ ticker: string, accent: string, accentSoft: string, nebula: string, seed: number }} TickerTheme */

function theme(ticker, accent, accentSoft, nebula) {
  return Object.freeze({ ticker, accent, accentSoft, nebula, seed: seedFor(ticker) });
}

/** Stabil 32 bites mag a ticker nevéből (FNV-1a). */
export function seedFor(text) {
  let hash = 0x811c9dc5;
  for (const char of String(text).toUpperCase()) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

const CURATED = Object.freeze({
  NVDA: theme('NVDA', '#34d399', '#a7f3d0', '#0f3d33'),
  AMD: theme('AMD', '#fb7185', '#fecdd3', '#3d1420'),
  MSFT: theme('MSFT', '#60a5fa', '#bfdbfe', '#132a4d'),
});

function hslToHex(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (x) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

/** A névből számolt téma ismeretlen tickerhez (az árnyalat a magból jön). */
function derivedTheme(ticker) {
  const hue = seedFor(ticker) % 360;
  return Object.freeze({
    ticker,
    accent: hslToHex(hue, 0.85, 0.65),
    accentSoft: hslToHex(hue, 0.9, 0.85),
    nebula: hslToHex(hue, 0.55, 0.15),
    seed: seedFor(ticker),
  });
}

/** @param {string} ticker @returns {TickerTheme} */
export function themeForTicker(ticker) {
  const symbol = String(ticker ?? '').trim().toUpperCase();
  if (!symbol) return CURATED.NVDA;
  return CURATED[symbol] ?? derivedTheme(symbol);
}

export const CURATED_TICKERS = Object.freeze(Object.keys(CURATED));
