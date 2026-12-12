import { useCallback, useState } from 'react';
import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { useAsync } from '../../../shared/hooks/useAsync.js';
import { playSound } from '../../../shared/sound/soundEngine.js';

/** A napló adatai és műveletei; minden változás után újratölti a listát és az összesítést. */
export function useJournal() {
  const { journal } = useServices();
  const [version, setVersion] = useState(0);
  const trades = useAsync((signal) => journal.listTrades({ signal }), [journal, version]);
  const stats = useAsync((signal) => journal.getStats({ signal }), [journal, version]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setVersion((value) => value + 1);
      playSound('success');
      return true;
    } catch (caught) {
      setError(caught);
      playSound('error');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return {
    trades,
    stats,
    busy,
    error,
    record: (draft) => run(() => journal.record(draft)),
    close: (id, exitDate, exitPrice) => run(() => journal.close(id, exitDate, exitPrice)),
    remove: (id) => run(() => journal.remove(id)),
  };
}
