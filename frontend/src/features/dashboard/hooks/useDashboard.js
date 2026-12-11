import { useEffect, useState } from 'react';
import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { useAsync } from '../../../shared/hooks/useAsync.js';

const PREFERRED_RUN = 'test2';

/** A dashboard adatai: a futások listája és a kiválasztott futás összevetése. */
export function useDashboard() {
  const { experiments } = useServices();
  const runs = useAsync((signal) => experiments.listRuns({ signal }), [experiments]);
  const [selectedRunId, setSelectedRunId] = useState(null);

  useEffect(() => {
    if (selectedRunId || !runs.data?.length) return;
    const preferred = runs.data.find((run) => run.id === PREFERRED_RUN) ?? runs.data.at(-1);
    setSelectedRunId(preferred.id);
  }, [runs.data, selectedRunId]);

  const comparison = useAsync(
    (signal) => (selectedRunId ? experiments.getComparison(selectedRunId, { signal }) : new Promise(() => {})),
    [experiments, selectedRunId],
  );

  const selection = useAsync(
    (signal) => (selectedRunId ? experiments.getSelection(selectedRunId, { signal }) : new Promise(() => {})),
    [experiments, selectedRunId],
  );

  return { runs, comparison, selection, selectedRunId, selectRun: setSelectedRunId };
}
