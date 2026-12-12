/**
 * A magyarázat erőtere (tiszta függvény, three.js nélkül).
 *
 * Minden jellemzőcsoport egy erő, amely a becslés magja felé hat:
 *  - a hossza és a részecskesűrűsége a csoport fontossági részesedése (0…1)
 *  - az ingadozást növelő csoportok felülről (meleg), a csökkentők alulról (hideg)
 *  - a félgömbön belüli irány (azimut) csak elrendezés, nem adat
 *
 * Azonos csoport több jellemzője összeadódik; a negatív fontosság (zaj) 0-nak számít.
 */

export const FORCE_MIN_LENGTH = 6;
export const FORCE_MAX_LENGTH = 22;
const ELEVATION = Math.PI / 4.2;

/** @param {{ group: string, importance: number, direction: 'up'|'down' }[]} drivers */
export function aggregateForces(drivers) {
  const byGroup = new Map();
  for (const driver of drivers) {
    const importance = Math.max(0, Number.isFinite(driver.importance) ? driver.importance : 0);
    const current = byGroup.get(driver.group) ?? { group: driver.group, importance: 0, up: 0, down: 0 };
    current.importance += importance;
    current[driver.direction === 'down' ? 'down' : 'up'] += importance;
    byGroup.set(driver.group, current);
  }
  const total = [...byGroup.values()].reduce((sum, force) => sum + force.importance, 0);
  return [...byGroup.values()]
    .filter((force) => force.importance > 0)
    .map((force) => ({
      group: force.group,
      share: total > 0 ? force.importance / total : 0,
      direction: force.up >= force.down ? 'up' : 'down',
    }))
    .sort((a, b) => b.share - a.share);
}

/**
 * @returns {{ group: string, share: number, direction: 'up'|'down', origin: [number, number, number], length: number }[]}
 */
export function forceField(drivers) {
  const forces = aggregateForces(drivers);
  const counts = { up: 0, down: 0 };
  const totals = {
    up: forces.filter((f) => f.direction === 'up').length,
    down: forces.filter((f) => f.direction === 'down').length,
  };
  const top = forces[0]?.share ?? 1;
  return forces.map((force) => {
    const slot = counts[force.direction]++;
    const azimuth = (slot / Math.max(1, totals[force.direction])) * Math.PI * 2 + (force.direction === 'down' ? Math.PI / 5 : 0);
    const elevation = force.direction === 'up' ? ELEVATION : -ELEVATION;
    const length = FORCE_MIN_LENGTH + (FORCE_MAX_LENGTH - FORCE_MIN_LENGTH) * (force.share / top);
    const unit = [Math.cos(elevation) * Math.cos(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.sin(azimuth)];
    return { ...force, length, origin: unit.map((u) => u * length) };
  });
}
