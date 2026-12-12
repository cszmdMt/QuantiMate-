import { describe, expect, it } from 'vitest';
import { VIEW_TRANSITION, horizonTransitionName, transitionStyle } from '../../src/shared/transitions/viewTransitionNames.js';

const CSS_IDENT = /^-?[a-z_][a-z0-9_-]*$/i;

describe('View Transition nevek', () => {
  it('minden állandó név érvényes, egyedi CSS-azonosító', () => {
    const names = Object.values(VIEW_TRANSITION);
    for (const name of names) expect(name).toMatch(CSS_IDENT);
    expect(new Set(names).size).toBe(names.length);
  });

  it('horizontonként külön név, érvénytelen horizontnál nincs közös elem', () => {
    expect(horizonTransitionName(1)).toBe('qm-horizon-1');
    expect(horizonTransitionName('21')).toBe('qm-horizon-21');
    expect(horizonTransitionName(0)).toBe('none');
    expect(horizonTransitionName('x')).toBe('none');
  });

  it('React-stílusként adható át', () => {
    expect(transitionStyle('qm-brand')).toEqual({ viewTransitionName: 'qm-brand' });
  });
});
