import { describe, expect, it } from 'vitest';
import { CHAIN_SPACING, hashChainLayout, integrityPulsePath, shortHash } from '../../src/shared/scene/visuals/hashChainLayout.js';

const entries = [
  { mode: 'backfill', insideBand: true },
  { mode: 'catchup', insideBand: false },
  { mode: 'live', insideBand: null },
  { mode: 'ismeretlen', insideBand: undefined },
];

describe('hash-lánc elrendezés', () => {
  it('időrendben, egyenletes lépésközzel, középre igazítva', () => {
    const blocks = hashChainLayout(entries);
    const xs = blocks.map((block) => block.position[0]);
    expect(xs[1] - xs[0]).toBeCloseTo(CHAIN_SPACING);
    expect(xs[0] + xs[xs.length - 1]).toBeCloseTo(0);
  });

  it('mód és kimenet a bejegyzésből, ismeretlen mód visszamenőlegesnek számít', () => {
    const blocks = hashChainLayout(entries);
    expect(blocks.map((b) => b.tone)).toEqual(['backfill', 'catchup', 'live', 'backfill']);
    expect(blocks.map((b) => b.outcome)).toEqual(['inside', 'outside', 'pending', 'pending']);
  });

  it('a törés helyétől minden blokk sérültnek számít', () => {
    expect(hashChainLayout(entries, { brokenIndex: 2 }).map((b) => b.broken)).toEqual([false, false, true, true]);
    expect(hashChainLayout(entries).some((b) => b.broken)).toBe(false);
  });

  it('üres láncra üres elrendezés', () => {
    expect(hashChainLayout([])).toEqual([]);
  });
});

describe('ellenőrző impulzus', () => {
  it('ép láncnál végigfut', () => {
    expect(integrityPulsePath(60)).toEqual({ stopIndex: 59, intact: true });
  });

  it('törésnél a törés blokkjánál áll meg', () => {
    expect(integrityPulsePath(60, 12)).toEqual({ stopIndex: 12, intact: false });
    expect(integrityPulsePath(5, 99)).toEqual({ stopIndex: 4, intact: false });
  });

  it('üres lánc', () => {
    expect(integrityPulsePath(0)).toEqual({ stopIndex: 0, intact: true });
  });
});

describe('shortHash', () => {
  it('a hosszú hash eleje és vége marad', () => {
    expect(shortHash('a'.repeat(10) + 'b'.repeat(40) + 'c'.repeat(6))).toBe(`${'a'.repeat(10)}…${'c'.repeat(6)}`);
    expect(shortHash('rovid')).toBe('rovid');
    expect(shortHash(null)).toBe('');
  });
});
