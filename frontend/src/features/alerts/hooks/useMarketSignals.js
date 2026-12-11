import { useMemo } from 'react';
import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { useAsync } from '../../../shared/hooks/useAsync.js';

/**
 * Az értesítések bemenő jelei a meglévő végpontokból. Ami nem érhető el,
 * az `null` marad — a kiértékelő motor ezt „nincs adat”-ként jelzi.
 */
export function useMarketSignals(ticker = 'NVDA', refreshKey = 0) {
  const { briefing, ledger } = useServices();
  const brief = useAsync((signal) => briefing.getBriefing(ticker, { signal }).catch(() => null), [briefing, ticker, refreshKey]);
  const live = useAsync((signal) => ledger.getStatus({ signal }).catch(() => null), [ledger, refreshKey]);

  return useMemo(() => {
    const b = brief.data;
    const l = live.data;
    return {
      loading: brief.status === 'loading' || live.status === 'loading',
      signals: {
        regime: b?.regime ?? null,
        earnings: b?.nextEarnings ?? null,
        volatility: b?.volatility?.daily ?? null,
        driftAlarm: l ? l.psiSeverity === 'alert' || l.hasCusumAlarm : null,
        bandBreach: null, // napi záróár + előző napi sáv kell hozzá — az élő napló adja majd
      },
      sources: { briefing: Boolean(b), ledger: Boolean(l) },
    };
  }, [brief, live]);
}
