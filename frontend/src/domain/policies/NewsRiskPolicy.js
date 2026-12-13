/**
 * Hírkörnyezet kockázati és megjelenítési szabályok (Strategy, tiszta JS).
 *
 * Minden szöveg kizárólag kockázatról, kilengésről és bizonytalanságról szól —
 * irányt vagy befektetési tanácsot sosem fogalmaz meg.
 */

export const MODEL_BLIND_WARNING = 'A modell ezeket a híreket nem látta.';
export const DEFAULT_DISCLAIMER = 'Ez tájékoztatás, nem befektetési tanács.';
export const NETWORK_UNAVAILABLE_MESSAGE = 'A hírkörnyezet-értékelés most nem érhető el.';

export const NEWS_RISK_LEVEL_META = Object.freeze({
  low: Object.freeze({
    key: 'low',
    label: 'Alacsony',
    fullLabel: 'Alacsony kockázat',
    icon: '●',
    severity: 'ok',
  }),
  normal: Object.freeze({
    key: 'normal',
    label: 'Szokásos',
    fullLabel: 'Szokásos kockázat',
    icon: '○',
    severity: 'none',
  }),
  elevated: Object.freeze({
    key: 'elevated',
    label: 'Emelkedett',
    fullLabel: 'Emelkedett kockázat',
    icon: '▲',
    severity: 'watch',
  }),
  high: Object.freeze({
    key: 'high',
    label: 'Magas',
    fullLabel: 'Magas kockázat',
    icon: '⚠',
    severity: 'alert',
  }),
  unknown: Object.freeze({
    key: 'unknown',
    label: 'Ismeretlen',
    fullLabel: 'Ismeretlen kockázat',
    icon: '?',
    severity: 'none',
  }),
});

export const NEWS_TONE_META = Object.freeze({
  negative: Object.freeze({ key: 'negative', label: 'Negatív', icon: '−', severity: 'watch' }),
  neutral: Object.freeze({ key: 'neutral', label: 'Semleges', icon: '·', severity: 'none' }),
  positive: Object.freeze({ key: 'positive', label: 'Pozitív', icon: '+', severity: 'ok' }),
  mixed: Object.freeze({ key: 'mixed', label: 'Vegyes', icon: '±', severity: 'watch' }),
  unknown: Object.freeze({ key: 'unknown', label: 'Ismeretlen', icon: '?', severity: 'none' }),
});

export const NEWS_IMPACT_META = Object.freeze({
  negative: Object.freeze({ key: 'negative', label: 'Negatív hatás', shortLabel: 'Negatív', icon: '−', severity: 'alert' }),
  neutral: Object.freeze({ key: 'neutral', label: 'Semleges hatás', shortLabel: 'Semleges', icon: '·', severity: 'none' }),
  positive: Object.freeze({ key: 'positive', label: 'Pozitív hatás', shortLabel: 'Pozitív', icon: '+', severity: 'ok' }),
  unknown: Object.freeze({ key: 'unknown', label: 'Ismeretlen hatás', shortLabel: 'Ismeretlen', icon: '?', severity: 'none' }),
});

export const NEWS_SOURCE_META = Object.freeze({
  yahoo: Object.freeze({ key: 'yahoo', label: 'Yahoo Finance', shortLabel: 'Yahoo' }),
  sec: Object.freeze({ key: 'sec', label: 'SEC-bejelentés', shortLabel: 'SEC' }),
  unknown: Object.freeze({ key: 'unknown', label: 'Ismeretlen forrás', shortLabel: 'Forrás' }),
});

export const NEWS_STATUS_META = Object.freeze({
  ok: Object.freeze({
    key: 'ok',
    label: 'Aktuális',
    icon: '●',
    severity: 'ok',
    message: 'Naprakész hírértékelés.',
  }),
  unavailable: Object.freeze({
    key: 'unavailable',
    label: 'Nincs adat',
    icon: '○',
    severity: 'none',
    message: 'Még nincs hírértékelés erre a napra.',
  }),
  no_api_key: Object.freeze({
    key: 'no_api_key',
    label: 'Kulcs hiányzik',
    icon: 'ⓘ',
    severity: 'watch',
    message: 'A hírek elemzéséhez Gemini API-kulcs kell (.env). A hírek listája ettől még látható.',
  }),
  error: Object.freeze({
    key: 'error',
    label: 'Hiba',
    icon: '!',
    severity: 'alert',
    message: 'A legutóbbi hírelemzés nem sikerült.',
  }),
  stale: Object.freeze({
    key: 'stale',
    label: 'Régebbi',
    icon: '◷',
    severity: 'watch',
    message: 'Az utolsó hírelemzés régebbi — lehet, hogy elavult.',
  }),
  unknown: Object.freeze({
    key: 'unknown',
    label: 'Nem elérhető',
    icon: '?',
    severity: 'none',
    message: NETWORK_UNAVAILABLE_MESSAGE,
  }),
});

const MODEL_BLIND_PREFIX = /^A modell ezeket a híreket nem látta\.?\s*/i;

/**
 * A backend `disclaimer_hu` szövegéből a figyelmeztetés utáni rész. A felület a
 * MODEL_BLIND_WARNING mondatot külön, kiemelve írja ki, ezért itt levágjuk, hogy ne
 * ismétlődjön; üres vagy hiányzó szövegnél az alapértelmezett nyilatkozat marad.
 */
export function disclaimerBody(disclaimerHu) {
  const raw = typeof disclaimerHu === 'string' ? disclaimerHu.trim() : '';
  const stripped = raw.replace(MODEL_BLIND_PREFIX, '').trim();
  return stripped || DEFAULT_DISCLAIMER;
}

export function riskLevelMeta(level) {
  return NEWS_RISK_LEVEL_META[level] ?? NEWS_RISK_LEVEL_META.unknown;
}

export function toneMeta(tone) {
  return NEWS_TONE_META[tone] ?? NEWS_TONE_META.unknown;
}

export function impactMeta(impact) {
  return NEWS_IMPACT_META[impact] ?? NEWS_IMPACT_META.unknown;
}

export function sourceMeta(source) {
  return NEWS_SOURCE_META[source] ?? NEWS_SOURCE_META.unknown;
}

export function statusMeta(status, asOf = null) {
  const base = NEWS_STATUS_META[status] ?? NEWS_STATUS_META.unknown;
  if (status === 'stale' && asOf) {
    return Object.freeze({
      ...base,
      message: `Az utolsó hírelemzés régebbi (${asOf}) — lehet, hogy elavult.`,
    });
  }
  return base;
}

/** Közelgő esemény magyar, iránymentes felirata. */
export function formatUpcomingEvent(event) {
  if (!event) return null;
  const dateSuffix = event.date ? ` (${event.date})` : '';
  if (event.type === 'earnings') {
    if (event.daysUntil === 0) return `Gyorsjelentés ma${dateSuffix}`;
    if (event.daysUntil === 1) return `Gyorsjelentés holnap${dateSuffix}`;
    if (Number.isFinite(event.daysUntil) && event.daysUntil > 1) {
      return `Gyorsjelentés ${event.daysUntil} nap múlva${dateSuffix}`;
    }
    return `Közelgő gyorsjelentés${dateSuffix}`;
  }
  return `Közelgő esemény${dateSuffix}`;
}
