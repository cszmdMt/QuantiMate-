import { ValidationError } from '../../core/errors/AppError.js';
import {
  NewsContext,
  NewsDriver,
  NewsHistoryEntry,
  NewsUpcomingEvent,
} from '../../domain/models/NewsContext.js';

/**
 * API-szerződés — `GET /api/v1/news-context/{ticker}`:
 * {
 *   "ticker": "NVDA", "status": "ok|unavailable|no_api_key|error|stale",
 *   "as_of": "2026-12-11" | null, "generated_at": "..." | null,
 *   "risk_level": "low|normal|elevated|high" | null,
 *   "tone": "negative|neutral|positive|mixed" | null,
 *   "summary_hu": "..." | null, "implication_hu": "..." | null,
 *   "drivers": [{ "title", "source", "published_at", "url", "impact" }],
 *   "upcoming_events": [{ "type", "date", "days_until" }],
 *   "model": "..." | null, "chain_ok": true, "disclaimer_hu": "..."
 * }
 */
export function toNewsContext(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    throw new ValidationError('Hibás hírkörnyezet-válasz.');
  }
  if (typeof json.status !== 'string' || !json.status.trim()) {
    throw new ValidationError('Hiányzó státusz a hírkörnyezet-válaszban.');
  }

  const drivers = Array.isArray(json.drivers)
    ? json.drivers
        .filter((d) => d && typeof d === 'object')
        .map(
          (d) =>
            new NewsDriver({
              title: d.title,
              source: d.source ?? null,
              publishedAt: d.published_at ?? null,
              url: d.url ?? null,
              impact: d.impact ?? null,
            }),
        )
    : [];

  const upcomingEvents = Array.isArray(json.upcoming_events)
    ? json.upcoming_events
        .filter((e) => e && typeof e === 'object')
        .map(
          (e) =>
            new NewsUpcomingEvent({
              type: e.type,
              date: e.date ?? null,
              daysUntil: e.days_until ?? null,
            }),
        )
    : [];

  return new NewsContext({
    ticker: json.ticker ?? '',
    status: json.status,
    asOf: json.as_of ?? null,
    generatedAt: json.generated_at ?? null,
    riskLevel: json.risk_level ?? null,
    tone: json.tone ?? null,
    summaryHu: json.summary_hu ?? null,
    implicationHu: json.implication_hu ?? null,
    drivers,
    upcomingEvents,
    model: json.model ?? null,
    chainOk: typeof json.chain_ok === 'boolean' ? json.chain_ok : null,
    disclaimerHu: json.disclaimer_hu ?? '',
  });
}

/**
 * API-szerződés — `GET /api/v1/news-context/{ticker}/history?limit=60`:
 * [{ "as_of": "2026-12-10", "status": "ok", "risk_level": "normal", "tone": "neutral" }]
 * Időrendben, a legrégebbi elöl.
 */
export function toNewsHistory(json) {
  if (!Array.isArray(json)) {
    throw new ValidationError('Hibás hírkörnyezet-előzmény válasz.');
  }
  return Object.freeze(
    json
      .filter((item) => item && typeof item === 'object')
      .map(
        (item) =>
          new NewsHistoryEntry({
            asOf: item.as_of ?? null,
            status: item.status ?? null,
            riskLevel: item.risk_level ?? null,
            tone: item.tone ?? null,
          }),
      )
      .sort((a, b) => String(a.asOf ?? '').localeCompare(String(b.asOf ?? ''))),
  );
}
