import { useEffect } from 'react';
import { SafeStorage } from '../../../core/storage/SafeStorage.js';
import { marketSignal, marketState } from '../../../domain/policies/MarketSignals.js';
import { playSound } from '../../../shared/sound/soundEngine.js';

const storage = new SafeStorage();
const storageKey = (ticker) => `qm.sound.market.${ticker}`;

function readState(ticker) {
  try {
    return JSON.parse(storage.get(storageKey(ticker)) ?? 'null');
  } catch {
    return null;
  }
}

/**
 * A tickerenként utoljára „hallott” napi állapothoz képest megszólaltatja az új
 * előrejelzés vagy a rezsimváltás hangját, majd elmenti az új állapotot (így a
 * következő megnyitáskor is csak a valódi változásra szól). A `briefing` már a
 * kiválasztott tickerhez tartozó összefoglaló legyen (vagy `null`).
 */
export function useMarketSignalSound(ticker, briefing) {
  const current = marketState(briefing);
  const asOf = current?.asOf ?? null;
  const regime = current?.regime ?? null;

  useEffect(() => {
    if (!ticker || !asOf) return;
    const next = { asOf, regime };
    const signal = marketSignal(readState(ticker), next);
    if (signal) playSound(signal);
    if (signal || !readState(ticker)) storage.set(storageKey(ticker), JSON.stringify(next));
  }, [ticker, asOf, regime]);
}
