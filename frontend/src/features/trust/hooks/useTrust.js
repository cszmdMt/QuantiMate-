import { useMemo } from 'react';
import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { assessTrust } from '../../../domain/policies/TrustPolicy.js';
import { useAsync } from '../../../shared/hooks/useAsync.js';

const PUBLISHED_RUN = 'test2';

/** A bizalmi értékelés adatai: közzétett kalibráció + élő napló (ha elérhető). */
export function useTrust(version = 'V8.5') {
  const { experiments, ledger } = useServices();
  const calibration = useAsync((signal) => experiments.getCalibration(PUBLISHED_RUN, { signal }), [experiments]);
  const live = useAsync((signal) => ledger.getStatus({ signal }).catch(() => null), [ledger]);

  const assessment = useMemo(() => {
    if (calibration.status === 'loading' || live.status === 'loading') return null;
    return assessTrust({ calibration: calibration.data, version, ledger: live.data });
  }, [calibration, live, version]);

  return { calibration, live, assessment, version };
}
