/** Megjelenítési szabályok: számok, arányok, hash-ek egységes formázása. */

export function formatLoss(value, metric) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return metric === 'MAPE %' ? `${value.toFixed(3)} %` : value.toFixed(4);
}

export function formatSignedLoss(value, metric) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  if (value === 0) return metric === 'MAPE %' ? '±0.000 pp' : '±0.0000';
  const sign = value > 0 ? '+' : '−';
  const magnitude = Math.abs(value);
  return metric === 'MAPE %' ? `${sign}${magnitude.toFixed(3)} pp` : `${sign}${magnitude.toFixed(4)}`;
}

export function formatRate(rate) {
  if (rate === null || rate === undefined || Number.isNaN(rate)) return '—';
  return `${(rate * 100).toFixed(1)} %`;
}

export function formatSignedRate(rate) {
  if (rate === null || rate === undefined || Number.isNaN(rate)) return '—';
  if (Math.abs(rate) < 0.00005) return '±0.00 %';
  return `${rate > 0 ? '+' : '−'}${Math.abs(rate * 100).toFixed(2)} %`;
}

export function shortHash(hash, length = 10) {
  return hash ? hash.slice(0, length) : '—';
}
