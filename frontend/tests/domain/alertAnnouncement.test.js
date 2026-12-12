import { describe, expect, it } from 'vitest';
import { alertAnnouncement } from '../../src/domain/policies/AlertAnnouncement.js';

const result = (label, message) => ({ rule: { definition: { label } }, message });

describe('riasztás-felolvasás szövege', () => {
  it('üres listára nincs mit felolvasni', () => {
    expect(alertAnnouncement([])).toBeNull();
    expect(alertAnnouncement(null)).toBeNull();
  });

  it('a szabály nevét és az üzenetet mondatként fűzi össze', () => {
    expect(alertAnnouncement([result('Turbulens piac', 'Az NVDA turbulens rezsimbe lépett')])).toBe(
      'QuantiMate riasztás. Turbulens piac. Az NVDA turbulens rezsimbe lépett.',
    );
    expect(alertAnnouncement([result('Modell-drift', 'PSI riasztás!')])).toBe('QuantiMate riasztás. Modell-drift. PSI riasztás!');
  });

  it('legfeljebb hármat olvas fel, a többit összesíti', () => {
    const many = Array.from({ length: 5 }, (_, i) => result(`Szabály ${i + 1}`, 'jelez'));
    const text = alertAnnouncement(many);
    expect(text).toContain('Szabály 3.');
    expect(text).not.toContain('Szabály 4.');
    expect(text).toMatch(/További 2 riasztás az értesítési oldalon\.$/);
  });
});
