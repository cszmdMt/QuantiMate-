/**
 * A napi hírkörnyezet-értékelés domain modelljei (tiszta JS, React nélkül).
 *
 * Ismeretlen enum-értékek esetén biztonságosan 'unknown'-ra esik vissza — nem omlik össze.
 */

export const NEWS_STATUSES = Object.freeze(['ok', 'unavailable', 'no_api_key', 'error', 'stale']);
export const NEWS_RISK_LEVELS = Object.freeze(['low', 'normal', 'elevated', 'high']);
export const NEWS_TONES = Object.freeze(['negative', 'neutral', 'positive', 'mixed']);
export const NEWS_IMPACTS = Object.freeze(['negative', 'neutral', 'positive']);
export const NEWS_SOURCES = Object.freeze(['yahoo', 'sec']);

function normalizeEnum(value, allowed) {
  if (value === null || value === undefined || value === '') return null;
  const normalized = String(value).trim().toLowerCase();
  return allowed.includes(normalized) ? normalized : 'unknown';
}

export class NewsDriver {
  constructor({ title, source = null, publishedAt = null, url = null, impact = null }) {
    this.title = title ? String(title) : '';
    this.source = normalizeEnum(source, NEWS_SOURCES);
    this.publishedAt = publishedAt ?? null;
    this.url = typeof url === 'string' && /^https?:\/\//i.test(url) ? url : null;
    this.impact = normalizeEnum(impact, NEWS_IMPACTS);
    Object.freeze(this);
  }
}

export class NewsUpcomingEvent {
  constructor({ type, date = null, daysUntil = null }) {
    this.type = type ? String(type).trim().toLowerCase() : 'unknown';
    this.date = date ?? null;
    this.daysUntil = Number.isFinite(daysUntil) ? daysUntil : null;
    Object.freeze(this);
  }
}

export class NewsHistoryEntry {
  constructor({ asOf, status = null, riskLevel = null, tone = null }) {
    this.asOf = asOf ?? null;
    this.status = normalizeEnum(status, NEWS_STATUSES) ?? 'unknown';
    this.riskLevel = normalizeEnum(riskLevel, NEWS_RISK_LEVELS);
    this.tone = normalizeEnum(tone, NEWS_TONES);
    Object.freeze(this);
  }

  get hasElevatedRisk() {
    return this.riskLevel === 'elevated' || this.riskLevel === 'high';
  }
}

export class NewsContext {
  constructor({
    ticker,
    status = 'unavailable',
    asOf = null,
    generatedAt = null,
    riskLevel = null,
    tone = null,
    summaryHu = null,
    implicationHu = null,
    drivers = [],
    upcomingEvents = [],
    model = null,
    chainOk = null,
    disclaimerHu = '',
  }) {
    this.ticker = ticker ? String(ticker).toUpperCase() : '';
    this.status = normalizeEnum(status, NEWS_STATUSES) ?? 'unknown';
    this.asOf = asOf ?? null;
    this.generatedAt = generatedAt ?? null;
    this.riskLevel = normalizeEnum(riskLevel, NEWS_RISK_LEVELS);
    this.tone = normalizeEnum(tone, NEWS_TONES);
    this.summaryHu = summaryHu ?? null;
    this.implicationHu = implicationHu ?? null;
    this.drivers = Object.freeze(
      Array.isArray(drivers) ? drivers.map((d) => (d instanceof NewsDriver ? d : new NewsDriver(d))) : [],
    );
    this.upcomingEvents = Object.freeze(
      Array.isArray(upcomingEvents)
        ? upcomingEvents.map((e) => (e instanceof NewsUpcomingEvent ? e : new NewsUpcomingEvent(e)))
        : [],
    );
    this.model = model ?? null;
    // Hármas állapot: true = ép, false = sérült, null = nem ismert (hiányzó mező). Hiány ≠ „ép”.
    this.chainOk = chainOk === null || chainOk === undefined ? null : Boolean(chainOk);
    this.disclaimerHu = disclaimerHu ? String(disclaimerHu) : '';
    Object.freeze(this);
  }

  /**
   * Van-e értékelhető tartalom (friss vagy régebbi értékelés). A backend a 4 napnál
   * régebbi bejegyzést akkor is `stale`-nek jelöli, ha az eredetileg hibás vagy kulcs
   * nélküli futás volt — ilyenkor nincs kockázati szint, így nincs mit megjeleníteni.
   */
  get isAvailable() {
    if (this.status === 'ok') return true;
    return this.status === 'stale' && this.riskLevel !== null;
  }

  /** A legfrissebb értékelés 4 naptári napnál régebbi. */
  get isStale() {
    return this.status === 'stale';
  }

  /** Emelkedett vagy magas hírkockázat (csak ha van érvényes értékelés). */
  get hasElevatedRisk() {
    return this.isAvailable && (this.riskLevel === 'elevated' || this.riskLevel === 'high');
  }

  /** A legközelebbi közelgő gyorsjelentés (ha van). */
  get nextEarnings() {
    const earnings = this.upcomingEvents.filter((e) => e.type === 'earnings');
    if (earnings.length === 0) return null;
    return [...earnings].sort((a, b) => (a.daysUntil ?? Infinity) - (b.daysUntil ?? Infinity))[0];
  }
}
