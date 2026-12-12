import { describe, expect, it } from 'vitest';
import { scrambleFrame } from '../../src/core/motion/TextScrambler.js';

describe('scrambleFrame', () => {
  const text = '$ 132.47 · +4.6 %';

  it('a végén pontosan a végleges szöveg', () => {
    expect(scrambleFrame(text, 1)).toBe(text);
    expect(scrambleFrame(text, 1.3)).toBe(text);
  });

  it('a hossz és az írásjelek minden képkockán változatlanok', () => {
    for (let p = 0; p < 1; p += 0.05) {
      const frame = scrambleFrame(text, p, { seed: 7 });
      expect(frame).toHaveLength(text.length);
      for (const index of [0, 1, 5, 9, 10, 11, 16]) expect(frame[index]).toBe(text[index]);
    }
  });

  it('a számjegyek helyén zaj közben is számjegy áll (a szélesség nem ugrál)', () => {
    const frame = scrambleFrame('2026', 0, { seed: 3 });
    expect(frame).toMatch(/^\d{4}$/);
  });

  it('determinisztikus: ugyanaz a mag és haladás ugyanazt adja', () => {
    expect(scrambleFrame('QUANTIMATE', 0.4, { seed: 11 })).toBe(scrambleFrame('QUANTIMATE', 0.4, { seed: 11 }));
  });

  it('balról jobbra áll össze: félúton a szöveg eleje már kész', () => {
    const frame = scrambleFrame('ABCDEFGHIJKLMNOPQRST', 0.6, { seed: 1, spread: 0.2 });
    expect(frame.slice(0, 6)).toBe('ABCDEF');
  });

  it('üres és nem szöveges bemenetnél sem dob', () => {
    expect(scrambleFrame('', 0.5)).toBe('');
    expect(scrambleFrame(null, 0.5)).toBe('');
    expect(scrambleFrame(42, 1)).toBe('42');
  });
});
