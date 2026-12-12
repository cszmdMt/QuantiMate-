import { describe, expect, it } from 'vitest';
import {
  QUALITY_ORDER,
  QUALITY_PROFILES,
  isQualityTier,
  lowerTier,
  qualityProfile,
  withReducedMotion,
} from '../../src/core/quality/QualityProfiles.js';

describe('minőségi profilok', () => {
  it('minden szintnek van megváltoztathatatlan profilja ugyanazokkal a képességekkel', () => {
    const keys = Object.keys(QUALITY_PROFILES.ultra).sort();
    for (const tier of QUALITY_ORDER) {
      const profile = qualityProfile(tier);
      expect(profile.tier).toBe(tier);
      expect(Object.isFrozen(profile)).toBe(true);
      expect(Object.keys(profile).sort()).toEqual(keys);
    }
  });

  it('a takarékosabb szint soha nem drágább: képpont-sűrűség és ragyogás csökken', () => {
    for (let i = 1; i < QUALITY_ORDER.length; i += 1) {
      const stronger = qualityProfile(QUALITY_ORDER[i - 1]);
      const weaker = qualityProfile(QUALITY_ORDER[i]);
      expect(weaker.pixelRatioCap).toBeLessThanOrEqual(stronger.pixelRatioCap);
      expect(weaker.bloomStrength).toBeLessThanOrEqual(stronger.bloomStrength);
    }
  });

  it('visszaléptetés: ultra → normál → takarékos, alul megáll', () => {
    expect(lowerTier('ultra')).toBe('normal');
    expect(lowerTier('normal')).toBe('eco');
    expect(lowerTier('eco')).toBe('eco');
    expect(lowerTier('ismeretlen')).toBe('normal');
  });

  it('ismeretlen szint a normál profilt adja, és nem érvényes szint', () => {
    expect(qualityProfile('xyz').tier).toBe('normal');
    expect(isQualityTier('xyz')).toBe(false);
    expect(isQualityTier('eco')).toBe(true);
  });

  it('csökkentett mozgásnál a warp és a mutató-effektek kikapcsolnak, a többi marad', () => {
    const reduced = withReducedMotion(QUALITY_PROFILES.ultra);
    expect(reduced.warp).toBe(false);
    expect(reduced.pointerEffects).toBe(false);
    expect(reduced.bloom).toBe(true);
    expect(reduced.tier).toBe('ultra');
    expect(withReducedMotion(QUALITY_PROFILES.eco)).toBe(QUALITY_PROFILES.eco);
  });
});
