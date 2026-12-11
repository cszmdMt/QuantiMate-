/**
 * A közzétett kísérletek frontend domain modelljei (tiszta JS, React nélkül).
 * A „kisebb átlagos veszteség” leíró összevetés, nem szignifikanciateszt.
 */

export class ExperimentRun {
  constructor({ id, title, schemaVersion, versions, seeds, datePairs, experimentIds, snapshotIds, bands }) {
    Object.assign(this, { id, title, schemaVersion, versions, seeds, datePairs, experimentIds, snapshotIds, bands });
    Object.freeze(this);
  }

  get label() {
    return this.id.toUpperCase();
  }
}

export class VersionMetrics {
  constructor(props) {
    Object.assign(this, props);
    Object.freeze(this);
  }
}

export class BandComparison {
  constructor({ key, target, horizon, lossMetric, versions, lowerLossVersion, lossDelta, pairs }) {
    Object.assign(this, { key, target, horizon, lossMetric, versions, lowerLossVersion, lossDelta, pairs });
    Object.freeze(this);
  }

  get title() {
    return `${this.target.toUpperCase()} · ${this.horizon}D`;
  }

  get isTie() {
    return this.lowerLossVersion === null;
  }

  metricsFor(version) {
    return this.versions.find((metrics) => metrics.version === version) ?? null;
  }

  /** A veszteségkülönbség az első verzió átlagához viszonyítva (negatív = javult). */
  get relativeDelta() {
    const first = this.versions[0];
    if (this.lossDelta === null || !first || first.meanLoss === 0) return null;
    return this.lossDelta / Math.abs(first.meanLoss);
  }
}

export class ExperimentComparison {
  constructor({ run, bands }) {
    this.run = run;
    this.bands = bands;
    Object.freeze(this);
  }

  /** Verziónként hány sávban kisebb az átlagos veszteség, és hány a döntetlen. */
  get scoreboard() {
    const wins = Object.fromEntries(this.run.versions.map((version) => [version, 0]));
    let ties = 0;
    for (const band of this.bands) {
      if (band.isTie) ties += 1;
      else wins[band.lowerLossVersion] = (wins[band.lowerLossVersion] ?? 0) + 1;
    }
    return { wins, ties, total: this.bands.length };
  }
}
