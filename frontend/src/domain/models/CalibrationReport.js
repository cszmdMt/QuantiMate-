/** A közzétett előrejelzési sávok tényleges találati aránya (tiszta JS). */

export class Coverage {
  constructor({ nominal, pairs, rate, ciLow, ciHigh, honest }) {
    Object.assign(this, { nominal, pairs, rate, ciLow, ciHigh, honest });
    Object.freeze(this);
  }
}

export class BandCalibration {
  constructor({ key, target, horizon, versions }) {
    Object.assign(this, { key, target, horizon, versions });
    Object.freeze(this);
  }

  version(version) {
    return this.versions.find((v) => v.version === version) ?? this.versions.at(-1) ?? null;
  }
}

export class CalibrationReport {
  constructor({ runId, bands }) {
    this.runId = runId;
    this.bands = bands;
    Object.freeze(this);
  }
}
