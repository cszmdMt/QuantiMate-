import { ValidationError } from '../../core/errors/AppError.js';
import { SystemComponent, SystemHealth } from '../../domain/models/SystemHealth.js';

export function toSystemHealth(json) {
  if (!json || !Array.isArray(json.components)) throw new ValidationError('Hibás health válasz.');
  return new SystemHealth({
    status: json.status,
    version: json.version,
    linked: json.linked,
    components: json.components.map((component) => new SystemComponent(component)),
  });
}
