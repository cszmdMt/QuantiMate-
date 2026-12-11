import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { useAsync } from '../../../shared/hooks/useAsync.js';

export function useLedger() {
  const { ledger } = useServices();
  return useAsync((signal) => ledger.getStatus({ signal }), [ledger]);
}
