/**
 * A kezdőoldal hét neurális fürtje: mindegyik a QuantiMate egy valódi
 * moduljának felel meg. A `direction` a fürt gerincének iránya a
 * nyitó nézetből (x: jobbra, y: fel, z: a néző felé).
 */
export const CLUSTER_CATALOG = Object.freeze([
  {
    id: 'experiments',
    name: 'EXPERIMENTS',
    subtitle: 'v8 · v8.5 · repeated runs',
    colors: ['#fb7185', '#e11d48'],
    direction: [0.04, 1, -0.22],
    length: 60,
    keywords: ['experiment', 'kísérlet', 'kiserlet', 'v8', 'compare', 'összehasonl', 'result', 'eredmény'],
  },
  {
    id: 'forecast',
    name: 'FORECAST',
    subtitle: 'quantiles · conformal',
    colors: ['#38bdf8', '#2dd4bf'],
    direction: [0.78, 0.62, 0.12],
    length: 66,
    keywords: ['forecast', 'predict', 'előrejelz', 'elorejelz', 'quantile', 'kvantilis', 'conformal', 'konformális'],
  },
  {
    id: 'backtest',
    name: 'BACKTEST',
    subtitle: 'sizing · risk report',
    colors: ['#fb923c', '#f59e0b'],
    direction: [1, 0.04, -0.28],
    length: 70,
    keywords: ['backtest', 'trade', 'sizing', 'merton', 'risk', 'kockázat', 'sharpe', 'pozíció', 'pozicio'],
  },
  {
    id: 'ledger',
    name: 'LEDGER',
    subtitle: 'sha-256 · drift',
    colors: ['#4ade80', '#84cc16'],
    direction: [0.66, -0.74, 0.18],
    length: 62,
    keywords: ['ledger', 'napló', 'naplo', 'hash', 'sha', 'drift', 'psi', 'cusum', 'chain'],
  },
  {
    id: 'data',
    name: 'MARKET DATA',
    subtitle: 'prices · macro · news',
    colors: ['#facc15', '#fbbf24'],
    direction: [-0.7, -0.7, -0.12],
    length: 64,
    keywords: ['data', 'adat', 'market', 'piac', 'macro', 'makró', 'makro', 'fred', 'sec', 'price', 'ár', 'collect'],
  },
  {
    id: 'explain',
    name: 'EXPLAIN',
    subtitle: 'purged mda · treeshap',
    colors: ['#ff4d6d', '#ff758f'],
    direction: [-1, 0.08, 0.24],
    length: 66,
    keywords: ['explain', 'magyaráz', 'magyaraz', 'xai', 'shap', 'mda', 'feature', 'jellemző', 'why', 'miért'],
  },
  {
    id: 'regimes',
    name: 'REGIMES',
    subtitle: 'hmm · jump · sentiment',
    colors: ['#c084fc', '#f472b6'],
    direction: [-0.8, 0.6, -0.42],
    length: 68,
    keywords: ['regime', 'rezsim', 'hmm', 'jump', 'sentiment', 'szentiment', 'news', 'hír', 'hir', 'gemini'],
  },
]);

const START_PATTERN = /\b(start|kezd|kezdés|kezdes|launch|indít|indit|open)\b/i;

/** Igaz, ha a parancs a dashboard megnyitását kéri. */
export function isStartCommand(text) {
  return START_PATTERN.test(text.trim());
}

/**
 * A parancsszöveg kulcsszavai alapján visszaadja az érintett fürtök
 * indexét. Ha egyik sem illeszkedik, az összes fürt aktiválódik.
 */
export function matchClustersForCommand(text) {
  const normalized = text.toLowerCase();
  const matches = [];
  CLUSTER_CATALOG.forEach((cluster, index) => {
    if (cluster.keywords.some((keyword) => normalized.includes(keyword))) matches.push(index);
  });
  return matches.length > 0 ? matches : CLUSTER_CATALOG.map((_, index) => index);
}
