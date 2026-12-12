import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { useAsync } from '../../../shared/hooks/useAsync.js';

/** @param {string} ticker @param {number} [refreshKey] változása újratölti az összefoglalót */
export function useBriefing(ticker, refreshKey = 0) {
  const { briefing } = useServices();
  return useAsync((signal) => briefing.getBriefing(ticker, { signal }), [briefing, ticker, refreshKey]);
}
