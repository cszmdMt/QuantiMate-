/**
 * LightGBM-modellválasztások domain modellje (tiszta JS).
 * Minden szám a közzétett egyedi futásokból számolt valós gyakoriság.
 */

/** A fák számának sávjai a folyamábrához (0 = naiv/referencia, nincs fa). */
export const TREE_BUCKETS = Object.freeze([
  { id: 'none', label: 'no trees · naive', test: (n) => n === 0 },
  { id: 'few', label: '5 – 50 trees', test: (n) => n > 0 && n <= 50 },
  { id: 'mid', label: '100 – 400 trees', test: (n) => n > 50 && n <= 400 },
  { id: 'many', label: '800 – 1600 trees', test: (n) => n > 400 },
]);

const ARM_LABELS = Object.freeze({
  naive: 'naive (last close)',
  baseline: 'baseline features',
  all_available: 'all features',
  epu_trade: 'EPU trade policy',
  short_interest: 'short interest',
  short_volume: 'short volume',
  generic_nvda: 'generic NVDA',
  ewma: 'EWMA reference',
  har: 'HAR reference',
});

export function armLabel(arm) {
  return ARM_LABELS[arm] ?? arm.replace(/_/g, ' ');
}

export class VersionSelection {
  constructor({ version, runs, medianTrees, treeFreeShare, arms, trees, configs, combines }) {
    Object.assign(this, { version, runs, medianTrees, treeFreeShare, arms, trees, configs, combines });
    Object.freeze(this);
  }

  /** A leggyakoribb jellemzőcsoport. */
  get dominantArm() {
    return this.arms[0]?.name ?? null;
  }

  /** Futások száma fasávonként (TREE_BUCKETS sorrendben). */
  get bucketCounts() {
    return TREE_BUCKETS.map((bucket) => ({
      ...bucket,
      runs: this.trees.filter((t) => bucket.test(t.count)).reduce((sum, t) => sum + t.runs, 0),
    }));
  }
}

export class BandSelection {
  constructor({ key, target, horizon, versions }) {
    Object.assign(this, { key, target, horizon, versions });
    Object.freeze(this);
  }

  get title() {
    return `${this.target === 'price' ? 'PRICE' : 'VOL'} · ${this.horizon}D`;
  }

  version(version) {
    return this.versions.find((v) => v.version === version) ?? null;
  }
}

export class ModelSelection {
  constructor({ runId, bands }) {
    this.runId = runId;
    this.bands = bands;
    Object.freeze(this);
  }

  get versions() {
    return [...new Set(this.bands.flatMap((band) => band.versions.map((v) => v.version)))].sort();
  }

  /**
   * „Csokornyakkendő” folyamábra adatai egy verzióhoz: bal oldalon a
   * jellemzőcsoportok, középen a sávok, jobbra a fák száma. Mindkét oldal a
   * sávonkénti valós peremeloszlás — közös (csoport × fa) eloszlást nem állít.
   */
  flowFor(version, { maxArms = 7 } = {}) {
    const armTotals = new Map();
    for (const band of this.bands) {
      for (const arm of band.version(version)?.arms ?? []) {
        armTotals.set(arm.name, (armTotals.get(arm.name) ?? 0) + arm.runs);
      }
    }
    const ranked = [...armTotals.entries()].sort((a, b) => b[1] - a[1]);
    const kept = new Set(ranked.slice(0, maxArms).map(([name]) => name));
    const armId = (name) => (kept.has(name) ? name : 'other');

    const left = new Map();
    const right = new Map(TREE_BUCKETS.map((bucket) => [bucket.id, { id: bucket.id, label: bucket.label, runs: 0 }]));
    const inbound = [];
    const outbound = [];
    for (const band of this.bands) {
      const selection = band.version(version);
      if (!selection) continue;
      const perArm = new Map();
      for (const arm of selection.arms) perArm.set(armId(arm.name), (perArm.get(armId(arm.name)) ?? 0) + arm.runs);
      for (const [id, runs] of perArm) {
        if (!left.has(id)) left.set(id, { id, label: id === 'other' ? 'other groups' : armLabel(id), runs: 0 });
        left.get(id).runs += runs;
        inbound.push({ from: id, to: band.key, runs });
      }
      for (const bucket of selection.bucketCounts) {
        if (bucket.runs === 0) continue;
        right.get(bucket.id).runs += bucket.runs;
        outbound.push({ from: band.key, to: bucket.id, runs: bucket.runs });
      }
    }
    return {
      left: [...left.values()].sort((a, b) => b.runs - a.runs),
      center: this.bands
        .filter((band) => band.version(version))
        .map((band) => ({ id: band.key, label: band.title, target: band.target, runs: band.version(version).runs })),
      right: [...right.values()].filter((node) => node.runs > 0),
      inbound,
      outbound,
    };
  }
}
