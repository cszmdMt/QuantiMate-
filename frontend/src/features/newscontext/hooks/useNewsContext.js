import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { useAsync } from '../../../shared/hooks/useAsync.js';

/**
 * Betölti a kiválasztott ticker napi hírkörnyezet-értékelését, és opcionálisan
 * (haladó nézetben) az elmúlt ~60 nap előzményeit.
 *
 * Tickerváltáskor az előző kérés megszakad, és az előző ticker adata nem villan át.
 *
 * @param {string} ticker
 * @param {{ includeHistory?: boolean, limit?: number, refreshKey?: number }} [options]
 */
export function useNewsContext(ticker, { includeHistory = false, limit = 60, refreshKey = 0 } = {}) {
  const { newsContext } = useServices();
  const normalizedTicker = String(ticker ?? '').toUpperCase();

  const current = useAsync(
    (signal) => newsContext.getContext(normalizedTicker, { signal }),
    [newsContext, normalizedTicker, refreshKey],
  );

  const history = useAsync(
    (signal) => {
      if (!includeHistory) return Promise.resolve([]);
      return newsContext.getHistory(normalizedTicker, { limit, signal });
    },
    [newsContext, normalizedTicker, includeHistory, limit, refreshKey],
  );

  const sameTicker = current.data && current.data.ticker === normalizedTicker;

  return {
    status: current.status,
    data: sameTicker ? current.data : null,
    error: current.error,
    retry: current.retry,
    history: includeHistory
      ? {
          status: history.status,
          data: Array.isArray(history.data) ? history.data : [],
          error: history.error,
          retry: history.retry,
        }
      : { status: 'idle', data: [], error: null, retry: history.retry },
  };
}
