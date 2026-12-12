import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { PUBLISHED_STUDY, hasPublishedStudy } from '../../../domain/models/PublishedStudy.js';
import { useAsync } from '../../../shared/hooks/useAsync.js';

/**
 * Élő magyarázat (ha van) és a közzétett modellválasztások. A közzétett tanulságokat
 * csak annál a tickernél töltjük be, amelyre a tanulmány készült — máshol `null`.
 */
export function useWhy(ticker) {
  const { explain, experiments } = useServices();
  const applies = hasPublishedStudy(ticker);
  const live = useAsync((signal) => explain.getLatest(ticker, { signal }).catch(() => null), [explain, ticker]);
  const published = useAsync(
    (signal) => (applies ? experiments.getSelection(PUBLISHED_STUDY.run, { signal }) : Promise.resolve(null)),
    [experiments, applies],
  );
  return { live, published, applies };
}
