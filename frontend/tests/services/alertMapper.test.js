import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/core/errors/AppError.js';
import { fromAlertDraft, toAlertEvaluation, toAlertEvents } from '../../src/services/mappers/alertMapper.js';

const rule = { id: 3, kind: 'volatility_above', ticker: 'NVDA', threshold: 0.04, channel: 'browser', enabled: true, created_at: '2026-12-12T10:00:00Z' };

describe('riasztás-mapperek', () => {
  it('kiértékelés: szabály + állapot + üzenet', () => {
    const [item] = toAlertEvaluation([{ rule, status: 'triggered', message: 'A várható napi ingadozás 4.6 %', as_of: '2026-12-11' }]);
    expect(item.rule.id).toBe(3);
    expect(item.status).toBe('triggered');
    expect(item.asOf).toBe('2026-12-11');
    expect(() => toAlertEvaluation({})).toThrow(ValidationError);
  });

  it('eseménynapló: magyar címke a típushoz', () => {
    const [event] = toAlertEvents([{ id: 1, rule_id: 3, ticker: 'NVDA', kind: 'drift_alarm', message: 'x', as_of: '2026-12-11', created_at: 't', channel: 'in_app' }]);
    expect(event.label).not.toBe('drift_alarm');
    expect(event.ruleId).toBe(3);
  });

  it('a küszöb százalékból tört értékre vált', () => {
    expect(fromAlertDraft({ kind: 'volatility_above', ticker: ' NVDA ', threshold: '4,5', channel: 'in_app' })).toEqual({
      kind: 'volatility_above', ticker: 'NVDA', threshold: 0.045, channel: 'in_app',
    });
  });
});
