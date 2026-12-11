import { BaseApiService } from './BaseApiService.js';
import {
  toCalibrationReport,
  toExperimentComparison,
  toExperimentRun,
  toModelSelection,
} from './mappers/experimentMapper.js';

export class ExperimentService extends BaseApiService {
  listRuns(options) {
    return this.fetchMapped('/experiments', (json) => json.map(toExperimentRun), options);
  }

  getComparison(runId, options) {
    return this.fetchMapped(`/experiments/${encodeURIComponent(runId)}/comparison`, toExperimentComparison, options);
  }

  getCalibration(runId, options) {
    return this.fetchMapped(`/experiments/${encodeURIComponent(runId)}/calibration`, toCalibrationReport, options);
  }

  getSelection(runId, options) {
    return this.fetchMapped(`/experiments/${encodeURIComponent(runId)}/selection`, toModelSelection, options);
  }
}
