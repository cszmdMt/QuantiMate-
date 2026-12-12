import { createRng, randomRange } from './random.js';

const MIN_STARS = 7;
const MAX_STARS = 11;
const DEPTH = -380;

/**
 * Egy ticker „csillagképének” elrendezése a magjából (tiszta függvény):
 * egy szelíd véletlen bolyongás a háttér felső felén, egy-két elágazással,
 * mint a klasszikus csillagkép-ábrák. Ugyanabból a magból mindig ugyanaz.
 *
 * @param {number} seed
 * @returns {{ points: number[][], edges: number[][], brightness: number[] }}
 */
export function constellationLayout(seed) {
  const rng = createRng(seed);
  const count = MIN_STARS + Math.floor(rng() * (MAX_STARS - MIN_STARS + 1));
  const points = [];
  const edges = [];
  const brightness = [];

  let x = randomRange(rng, -170, 30);
  let y = randomRange(rng, 60, 130);
  let heading = randomRange(rng, -0.6, 0.6);
  const spineLength = Math.ceil(count * 0.7);

  for (let i = 0; i < spineLength; i += 1) {
    points.push([x, y, DEPTH + randomRange(rng, -25, 25)]);
    brightness.push(randomRange(rng, 0.55, 1));
    if (i > 0) edges.push([i - 1, i]);
    heading += randomRange(rng, -0.7, 0.7);
    const step = randomRange(rng, 26, 48);
    x += Math.cos(heading) * step;
    y += Math.sin(heading) * step * 0.6;
    y = Math.min(170, Math.max(20, y));
  }

  // Elágazások: a maradék csillagok a gerinc egy-egy pontjából indulnak.
  for (let i = spineLength; i < count; i += 1) {
    const from = Math.floor(rng() * spineLength);
    const [fx, fy, fz] = points[from];
    const angle = randomRange(rng, 0, Math.PI * 2);
    const step = randomRange(rng, 22, 40);
    points.push([fx + Math.cos(angle) * step, Math.min(175, Math.max(15, fy + Math.sin(angle) * step)), fz + randomRange(rng, -15, 15)]);
    brightness.push(randomRange(rng, 0.45, 0.85));
    edges.push([from, i]);
  }

  return { points, edges, brightness };
}

export const CONSTELLATION_MAX_STARS = MAX_STARS;
