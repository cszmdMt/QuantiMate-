import { describe, expect, it, vi } from 'vitest';
import { QualitySettings } from '../../src/core/quality/QualitySettings.js';
import { SafeStorage } from '../../src/core/storage/SafeStorage.js';

function settings({ detected = 'ultra', stored = null, reducedMotion = false } = {}) {
  const storage = new SafeStorage(null);
  if (stored) storage.set('qm.quality', stored);
  return { storage, settings: new QualitySettings({ storage, detectTier: () => detected, reducedMotion }) };
}

describe('QualitySettings', () => {
  it('alapból automatikus, és a becsült szintet használja', () => {
    const { settings: s } = settings({ detected: 'normal' });
    expect(s.preference).toBe('auto');
    expect(s.tier).toBe('normal');
    expect(s.profile.tier).toBe('normal');
  });

  it('a tárolt kézi választás érvényes, a hibás érték automatikusra esik vissza', () => {
    expect(settings({ stored: 'eco' }).settings.tier).toBe('eco');
    expect(settings({ stored: 'szuper' }).settings.preference).toBe('auto');
  });

  it('érvénytelen becslés esetén normál', () => {
    expect(settings({ detected: '???' }).settings.tier).toBe('normal');
  });

  it('a választást eltárolja és értesít', () => {
    const { settings: s, storage } = settings();
    const handler = vi.fn();
    s.subscribe(handler);
    s.setPreference('eco');
    expect(storage.get('qm.quality')).toBe('eco');
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({ tier: 'eco', previousTier: 'ultra', reason: 'preference' }));
    s.setPreference('eco');
    s.setPreference('hibás');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('akadozáskor automatikus módban szintenként lép vissza, alul megáll', () => {
    const { settings: s, storage } = settings({ detected: 'ultra' });
    expect(s.reportSustainedSlowness()).toBe(true);
    expect(s.tier).toBe('normal');
    expect(s.reportSustainedSlowness()).toBe(true);
    expect(s.tier).toBe('eco');
    expect(s.reportSustainedSlowness()).toBe(false);
    // a visszaléptetés nem kerül tárolásra
    expect(storage.get('qm.quality')).toBeNull();
  });

  it('kézi szintnél az akadozás nem írja felül a választást', () => {
    const { settings: s } = settings({ stored: 'ultra', detected: 'normal' });
    expect(s.reportSustainedSlowness()).toBe(false);
    expect(s.tier).toBe('ultra');
  });

  it('visszakapcsolás automatikusra újra a becsült szintről indul', () => {
    const { settings: s } = settings({ detected: 'ultra' });
    s.reportSustainedSlowness();
    s.setPreference('eco');
    s.setPreference('auto');
    expect(s.tier).toBe('ultra');
  });

  it('csökkentett mozgásnál a profil mozgásos effektjei kikapcsolnak', () => {
    const { settings: s } = settings({ detected: 'ultra', reducedMotion: true });
    expect(s.profile.warp).toBe(false);
    const handler = vi.fn();
    s.subscribe(handler);
    s.setReducedMotion(false);
    expect(s.profile.warp).toBe(true);
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({ reason: 'motion' }));
  });
});

describe('QualitySettings pillanatkép', () => {
  it('a profil változásig ugyanaz a példány, a verzió minden változáskor nő', () => {
    const storage = new SafeStorage(null);
    const s = new QualitySettings({ storage, detectTier: () => 'ultra', reducedMotion: true });
    expect(s.profile).toBe(s.profile);
    const before = s.version;
    s.setPreference('ultra');
    expect(s.version).toBe(before + 1);
    expect(s.profile.warp).toBe(false);
  });
});
