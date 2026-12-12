import { useMemo } from 'react';
import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { PUBLISHED_STUDY, hasPublishedStudy } from '../../../domain/models/PublishedStudy.js';
import { assessTrust } from '../../../domain/policies/TrustPolicy.js';
import { useAsync } from '../../../shared/hooks/useAsync.js';


/** A bizalmi értékelés adatai: közzétett kalibráció + élő napló (ha elérhető). */
export function useTrust(ticker = PUBLISHED_STUDY.ticker, version = PUBLISHED_STUDY.version) {
  const { experiments, ledger } = useServices();
  const published = hasPublishedStudy(ticker);
  const calibration = useAsync(
    (signal) => (published ? experiments.getCalibration(PUBLISHED_STUDY.run, { signal }) : Promise.resolve(null)),
    [experiments, published],
  );
  const live = useAsync((signal) => ledger.getStatus({ signal }, ticker).catch(() => null), [ledger, ticker]);

  const assessment = useMemo(() => {
    if (calibration.status === 'loading' || live.status === 'loading') return null;
    return assessTrust({ calibration: calibration.data, version, ledger: live.data });
  }, [calibration, live, version]);

  return { calibration, live, assessment, version, published };
}
