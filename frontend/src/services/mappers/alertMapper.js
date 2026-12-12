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

/** `/alerts/evaluation` → [{rule, status, message, asOf}] — a szerver az egyetlen igazságforrás. */
export function toAlertEvaluation(json) {
  if (!Array.isArray(json)) throw new ValidationError('Hibás kiértékelés-válasz.');
  return json.map((item) =>
    Object.freeze({ rule: toAlertRule(item.rule), status: item.status, message: item.message, asOf: item.as_of ?? null }),
  );
}

/** `/alerts/events` → a napi futás által rögzített riasztások. */
export function toAlertEvents(json) {
  if (!Array.isArray(json)) throw new ValidationError('Hibás eseménynapló-válasz.');
  return json.map((e) =>
    Object.freeze({
      id: e.id,
      ruleId: e.rule_id,
      ticker: e.ticker,
      kind: e.kind,
      label: ALERT_KINDS[e.kind]?.label ?? e.kind,
      message: e.message,
      asOf: e.as_of,
      createdAt: e.created_at,
      channel: e.channel ?? null,
    }),
  );
}
