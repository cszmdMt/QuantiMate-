import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const fonts = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/assets/fonts');

describe('betűkészletek', () => {
  const families = existsSync(fonts) ? readdirSync(fonts, { withFileTypes: true }).filter((d) => d.isDirectory()) : [];

  it('van legalább egy csomagolt betűcsalád', () => {
    expect(families.length).toBeGreaterThan(0);
  });

  it.each(families.map((d) => d.name))('%s: betűfájl és szabad licencszöveg is van mellette', (name) => {
    const files = readdirSync(resolve(fonts, name));
    expect(files.some((file) => /\.(woff2?|ttf)$/.test(file))).toBe(true);
    const licence = files.find((file) => file.endsWith('.txt'));
    expect(licence, 'hiányzó licencszöveg').toBeTruthy();
    expect(readFileSync(resolve(fonts, name, licence), 'utf-8')).toMatch(/SIL Open Font License/);
  });
});
