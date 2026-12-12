import { BaseApiService } from './BaseApiService.js';
import { fromAlertDraft, toAlertEvaluation, toAlertEvents, toAlertRule } from './mappers/alertMapper.js';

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

  /** A szabályok élő kiértékelése a napi naplóból (szerveroldalon). */
  evaluate(options) {
    return this.fetchMapped('/alerts/evaluation', toAlertEvaluation, options);
  }

  /** A napi futás által rögzített riasztások, legújabb elöl. */
  events(limit = 20, options) {
    return this.fetchMapped(`/alerts/events?limit=${limit}`, toAlertEvents, options);
  }

  remove(ruleId) {
    return this.http.delete(`/alerts/rules/${ruleId}`);
  }
}
