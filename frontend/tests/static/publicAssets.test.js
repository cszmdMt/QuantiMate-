import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const html = readFileSync(resolve(root, 'index.html'), 'utf-8');

describe('statikus fájlok', () => {
  it('az index.html minden gyökérrelatív hivatkozása létezik (public/ vagy src/)', () => {
    const refs = [...html.matchAll(/(?:href|src)="(\/[^"]+)"/g)].map((match) => match[1]);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      const inPublic = existsSync(resolve(root, 'public', `.${ref}`));
      const inSource = existsSync(resolve(root, `.${ref}`));
      expect(inPublic || inSource, `hiányzó fájl: ${ref}`).toBe(true);
    }
  });

  it('a robots.txt mindent tilt, és az oldal noindex', () => {
    expect(readFileSync(resolve(root, 'public/robots.txt'), 'utf-8')).toMatch(/Disallow: \/\s*$/m);
    expect(html).toContain('noindex');
  });
});
