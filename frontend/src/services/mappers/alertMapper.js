import { ValidationError } from '../../core/errors/AppError.js';
import { ALERT_KINDS, AlertRule } from '../../domain/models/AlertRule.js';

/**
 * API-szerződés — `/api/v1/alerts/rules`:
 *   GET → [RuleOut] · POST ← {kind, ticker, threshold?, channel} · PATCH /{id} ← {enabled} · DELETE /{id}
 */
export function toAlertRule(json) {
  if (!json || typeof json.id !== 'number') throw new ValidationError('Hibás szabály-válasz.');
  return new AlertRule({
    id: json.id,
    kind: json.kind,
    ticker: json.ticker,
    threshold: json.threshold,
    channel: json.channel,
    enabled: json.enabled,
    createdAt: json.created_at,
  });
}

/** Űrlap → API: a küszöböt a szabálytípus saját mértékegységéből váltja át. */
export function fromAlertDraft({ kind, ticker, threshold, channel }) {
  const spec = ALERT_KINDS[kind]?.threshold;
  const numeric = Number(String(threshold ?? '').replace(',', '.'));
  return {
    kind,
    ticker: ticker.trim(),
    threshold: spec && Number.isFinite(numeric) && numeric > 0 ? spec.toApi(numeric) : null,
    channel,
  };
}
