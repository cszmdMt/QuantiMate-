import { BaseApiService } from './BaseApiService.js';
import { fromAlertDraft, toAlertRule } from './mappers/alertMapper.js';

export class AlertService extends BaseApiService {
  listRules(options) {
    return this.fetchMapped('/alerts/rules', (json) => json.map(toAlertRule), options);
  }

  async create(draft) {
    return toAlertRule(await this.http.post('/alerts/rules', fromAlertDraft(draft)));
  }

  async setEnabled(ruleId, enabled) {
    return toAlertRule(await this.http.patch(`/alerts/rules/${ruleId}`, { enabled }));
  }

  remove(ruleId) {
    return this.http.delete(`/alerts/rules/${ruleId}`);
  }
}
