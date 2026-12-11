import { useState } from 'react';
import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { SIZING_STRATEGIES } from '../../../domain/models/BacktestReport.js';
import { useAsync } from '../../../shared/hooks/useAsync.js';

/** A legfrissebb backtest a kiválasztott pozícióméretezési stratégiával. */
export function useBacktest() {
  const { backtests } = useServices();
  const [sizing, setSizing] = useState(SIZING_STRATEGIES.merton.id);
  const report = useAsync((signal) => backtests.getLatest(sizing, { signal }), [backtests, sizing]);
  return { report, sizing, setSizing };
}
