import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { useAsync } from '../../../shared/hooks/useAsync.js';

export function useBriefing(ticker) {
  const { briefing } = useServices();
  return useAsync((signal) => briefing.getBriefing(ticker, { signal }), [briefing, ticker]);
}
