import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { useAsync } from '../../../shared/hooks/useAsync.js';

const PUBLISHED_RUN = 'test2';

/** Élő magyarázat (ha van) és a közzétett modellválasztások. */
export function useWhy(ticker) {
  const { explain, experiments } = useServices();
  const live = useAsync((signal) => explain.getLatest(ticker, { signal }).catch(() => null), [explain, ticker]);
  const published = useAsync((signal) => experiments.getSelection(PUBLISHED_RUN, { signal }), [experiments]);
  return { live, published };
}
