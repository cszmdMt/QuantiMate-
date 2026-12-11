import { BaseApiService } from './BaseApiService.js';
import { toSystemHealth } from './mappers/healthMapper.js';

export class HealthService extends BaseApiService {
  getHealth(options) {
    return this.fetchMapped('/health', toSystemHealth, options);
  }
}
