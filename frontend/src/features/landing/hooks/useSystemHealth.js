import { useEffect, useState } from 'react';
import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { env } from '../../../core/config/env.js';

/**
 * A backend health végpontjának időszakos lekérdezése.
 * @returns {{ health: import('../../../domain/models/SystemHealth.js').SystemHealth|null, status: 'loading'|'online'|'offline' }}
 */
export function useSystemHealth() {
  const { health: healthService } = useServices();
  const [state, setState] = useState({ health: null, status: 'loading' });

  useEffect(() => {
    let controller = new AbortController();
    let timer = 0;

    const poll = async () => {
      try {
        const health = await healthService.getHealth({ signal: controller.signal });
        setState({ health, status: 'online' });
      } catch {
        if (controller.signal.aborted) return;
        setState({ health: null, status: 'offline' });
      }
      timer = window.setTimeout(() => {
        controller = new AbortController();
        poll();
      }, env.healthPollMs);
    };
    poll();

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [healthService]);

  return state;
}
