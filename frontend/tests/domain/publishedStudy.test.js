import { describe, expect, it } from 'vitest';
import { PUBLISHED_STUDY, hasPublishedStudy } from '../../src/domain/models/PublishedStudy.js';

describe('közzétett tanulmány', () => {
  it('csak a saját tickerére vonatkozik (kis-nagybetűtől függetlenül)', () => {
    expect(PUBLISHED_STUDY.ticker).toBe('NVDA');
    expect(hasPublishedStudy('nvda')).toBe(true);
    expect(hasPublishedStudy('AMD')).toBe(false);
    expect(hasPublishedStudy(null)).toBe(false);
  });
});
