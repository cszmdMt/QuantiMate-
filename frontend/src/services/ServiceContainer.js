import { env } from '../core/config/env.js';
import { HttpClient } from '../core/http/HttpClient.js';
import { AlertService } from './AlertService.js';
import { BacktestService } from './BacktestService.js';
import { BriefingService } from './BriefingService.js';
import { ExperimentService } from './ExperimentService.js';
import { ExplainService } from './ExplainService.js';
import { ForecastService } from './ForecastService.js';
import { HealthService } from './HealthService.js';
import { JournalService } from './JournalService.js';
import { LedgerService } from './LedgerService.js';
import { NewsContextService } from './NewsContextService.js';
import { TickerService } from './TickerService.js';

/** Frontend Composition Root: itt jönnek létre a konkrét szolgáltatások. */
export function createServiceContainer({ httpClient } = {}) {
  const http = httpClient ?? new HttpClient({ baseUrl: env.apiBaseUrl, timeoutMs: env.requestTimeoutMs });
  return Object.freeze({
    experiments: new ExperimentService(http),
    forecasts: new ForecastService(http),
    backtests: new BacktestService(http),
    ledger: new LedgerService(http),
    tickers: new TickerService(http),
    journal: new JournalService(http),
    alerts: new AlertService(http),
    briefing: new BriefingService(http),
    newsContext: new NewsContextService(http),
    explain: new ExplainService(http),
    health: new HealthService(http),
  });
}
