import { describe, expect, it } from 'vitest';
import { SystemComponent } from '../../src/domain/models/SystemHealth.js';

describe('rendszerállapot-komponens', () => {
  it('nem élő állapotnál a részletet ki kell írni', () => {
    const stale = new SystemComponent({ id: 'daily_forecast', name: 'daily forecast', state: 'offline', detail: 'NVDA 2026-12-11 · AMD: chain broken at #3' });
    expect(stale.stateLabel).toBe('OFFLINE');
    expect(stale.needsAttention).toBe(true);
  });

  it('élő komponensnél elég a tooltip', () => {
    expect(new SystemComponent({ id: 'api', name: 'api', state: 'live', detail: 'ok' }).needsAttention).toBe(false);
  });
});
