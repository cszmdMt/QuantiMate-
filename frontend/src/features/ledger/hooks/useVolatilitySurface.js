import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { useAsync } from '../../../shared/hooks/useAsync.js';

/** A napló volatilitás-felülete a tickerhez. */
export function useVolatilitySurface(ticker) {
  const { ledger } = useServices();
  return useAsync((signal) => ledger.getSurface({ signal }, ticker), [ledger, ticker]);
}
