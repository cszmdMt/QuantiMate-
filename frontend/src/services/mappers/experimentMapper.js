import { ValidationError } from '../../core/errors/AppError.js';
import { BandComparison, ExperimentComparison, ExperimentRun, VersionMetrics } from '../../domain/models/ExperimentRun.js';
import { BandCalibration, CalibrationReport, Coverage } from '../../domain/models/CalibrationReport.js';
import { BandSelection, ModelSelection, VersionSelection } from '../../domain/models/ModelSelection.js';

function requireArray(value, field) {
  if (!Array.isArray(value)) throw new ValidationError(`Hiányzó vagy hibás mező: ${field}`);
  return value;
}

export function toExperimentRun(json) {
  return new ExperimentRun({
    id: json.id,
    title: json.title,
    schemaVersion: json.schema_version,
    versions: requireArray(json.versions, 'versions'),
    seeds: json.seeds,
    datePairs: json.date_pairs,
    experimentIds: json.experiment_ids ?? [],
    snapshotIds: json.snapshot_ids ?? [],
    bands: requireArray(json.bands, 'bands').map((band) => ({ key: band.key, target: band.target, horizon: band.horizon })),
  });
}

function toVersionMetrics(json) {
  return new VersionMetrics({
    version: json.version,
    pairs: json.pairs,
    meanLoss: json.mean_loss,
    meanReferenceLoss: json.mean_reference_loss,
    improvementVsReference: json.improvement_vs_reference,
    referenceWinRate: json.reference_win_rate,
    referenceTieRate: json.reference_tie_rate,
    directionHitRate: json.direction_hit_rate,
  });
}

function toBandComparison(json) {
  return new BandComparison({
    key: json.key,
    target: json.target,
    horizon: json.horizon,
    lossMetric: json.loss_metric,
    versions: requireArray(json.versions, 'versions').map(toVersionMetrics),
    lowerLossVersion: json.lower_loss_version,
    lossDelta: json.loss_delta,
    pairs: requireArray(json.pairs, 'pairs').map((pair) =>
      Object.freeze({
        pairId: pair.pair_id,
        forecastDate: pair.forecast_date,
        referenceLoss: pair.reference_loss,
        losses: { ...pair.losses },
      }),
    ),
  });
}

export function toExperimentComparison(json) {
  return new ExperimentComparison({
    run: toExperimentRun(json.experiment),
    bands: requireArray(json.bands, 'bands').map(toBandComparison),
  });
}

const toCountList = (object, key = 'name') =>
  Object.entries(object ?? {}).map(([name, runs]) => ({ [key]: key === 'count' ? Number(name) : name, runs }));

/** `GET /experiments/{id}/selection` → ModelSelection. */
export function toModelSelection(json) {
  return new ModelSelection({
    runId: json.id,
    bands: requireArray(json.bands, 'bands').map(
      (band) =>
        new BandSelection({
          key: band.key,
          target: band.target,
          horizon: band.horizon,
          versions: requireArray(band.versions, 'versions').map(
            (v) =>
              new VersionSelection({
                version: v.version,
                runs: v.runs,
                medianTrees: v.median_trees,
                treeFreeShare: v.tree_free_share,
                arms: toCountList(v.arms).sort((a, b) => b.runs - a.runs),
                trees: toCountList(v.trees, 'count').sort((a, b) => a.count - b.count),
                configs: toCountList(v.configs),
                combines: toCountList(v.combines),
              }),
          ),
        }),
    ),
  });
}

const toCoverage = (json) =>
  json
    ? new Coverage({
        nominal: json.nominal,
        pairs: json.pairs,
        rate: json.rate,
        ciLow: json.ci_low,
        ciHigh: json.ci_high,
        honest: json.honest,
      })
    : null;

/** `GET /experiments/{id}/calibration` → CalibrationReport. */
export function toCalibrationReport(json) {
  return new CalibrationReport({
    runId: json.id,
    bands: requireArray(json.bands, 'bands').map(
      (band) =>
        new BandCalibration({
          key: band.key,
          target: band.target,
          horizon: band.horizon,
          versions: requireArray(band.versions, 'versions').map((v) =>
            Object.freeze({
              version: v.version,
              calibrated90: toCoverage(v.calibrated_90),
              calibrated50: toCoverage(v.calibrated_50),
              raw90: toCoverage(v.raw_90),
              raw50: toCoverage(v.raw_50),
            }),
          ),
        }),
    ),
  });
}
