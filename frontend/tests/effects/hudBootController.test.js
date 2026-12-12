import { describe, expect, it } from 'vitest';
import { HUD_PANEL_SELECTOR, HudBootController } from '../../src/shared/effects/HudBootController.js';

describe('HudBootController lépcsőzés', () => {
  it('egy csoporton belül 70 ms-onként lépcsőz, felső korláttal', () => {
    const controller = new HudBootController(null, { now: () => 1000 });
    const delays = Array.from({ length: 14 }, () => controller.nextDelay());
    expect(delays.slice(0, 4)).toEqual([0, 70, 140, 210]);
    expect(Math.max(...delays)).toBe(700);
  });

  it('szünet után az új panelcsoport elölről kezdi', () => {
    let clock = 1000;
    const controller = new HudBootController(null, { now: () => clock });
    controller.nextDelay();
    controller.nextDelay();
    clock += 800;
    expect(controller.nextDelay()).toBe(0);
  });

  it('a panel-lista az ismert üvegpaneleket tartalmazza', () => {
    for (const selector of ['.qm-brief-hero', '.qm-horizon', '.qm-ledger__panel', '.qm-data-stage']) {
      expect(HUD_PANEL_SELECTOR).toContain(selector);
    }
  });
});
