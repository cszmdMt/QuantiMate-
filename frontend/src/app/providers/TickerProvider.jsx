import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useAsync } from '../../shared/hooks/useAsync.js';
import { useServices } from './ServiceProvider.jsx';

const STORAGE_KEY = 'qm.ticker';
const FALLBACK = 'NVDA';

function readStored() {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

const TickerContext = createContext({ ticker: FALLBACK, tickers: [], select: () => {} });

/**
 * A kiválasztott részvény az egész alkalmazásban. A választható lista a backend
 * `/tickers` végpontjából jön; ha az nem érhető el, az alapértelmezett NVDA marad.
 */
export function TickerProvider({ children }) {
  const { tickers: service } = useServices();
  const list = useAsync((signal) => service.list({ signal }).catch(() => []), [service]);
  const [chosen, setChosen] = useState(readStored);

  const tickers = list.data ?? [];
  const known = tickers.some((item) => item.ticker === chosen);
  const ticker = known ? chosen : (tickers[0]?.ticker ?? chosen ?? FALLBACK);

  const select = useCallback((next) => {
    setChosen(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // tárolás nélkül a választás csak erre a munkamenetre szól
    }
  }, []);

  const value = useMemo(() => ({ ticker, tickers, select }), [ticker, tickers, select]);
  return <TickerContext.Provider value={value}>{children}</TickerContext.Provider>;
}

export function useTicker() {
  return useContext(TickerContext);
}
