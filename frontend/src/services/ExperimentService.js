import { BaseApiService } from './BaseApiService.js';
import { toExperimentComparison, toExperimentRun } from './mappers/experimentMapper.js';

export class ExperimentService extends BaseApiService {
  listRuns(options) {
    return this.fetchMapped('/experiments', (json) => json.map(toExperimentRun), options);
  }

  getComparison(runId, options) {
    return this.fetchMapped(`/experiments/${encodeURIComponent(runId)}/comparison`, toExperimentComparison, options);
  }
}
