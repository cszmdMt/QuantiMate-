import { useMemo } from 'react';
import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { assessTrust } from '../../../domain/policies/TrustPolicy.js';
import { useAsync } from '../../../shared/hooks/useAsync.js';

const PUBLISHED_RUN = 'test2';
const PUBLISHED_TICKER = 'NVDA'; // a közzétett kalibrációs teszt csak erre a részvényre készült

/** A bizalmi értékelés adatai: közzétett kalibráció + élő napló (ha elérhető). */
export function useTrust(ticker = PUBLISHED_TICKER, version = 'V8.5') {
  const { experiments, ledger } = useServices();
  const published = ticker === PUBLISHED_TICKER;
  const calibration = useAsync(
    (signal) => (published ? experiments.getCalibration(PUBLISHED_RUN, { signal }) : Promise.resolve(null)),
    [experiments, published],
  );
  const live = useAsync((signal) => ledger.getStatus({ signal }, ticker).catch(() => null), [ledger, ticker]);

  const assessment = useMemo(() => {
    if (calibration.status === 'loading' || live.status === 'loading') return null;
    return assessTrust({ calibration: calibration.data, version, ledger: live.data });
  }, [calibration, live, version]);

  return { calibration, live, assessment, version, published };
}
