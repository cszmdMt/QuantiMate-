import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { useAsync } from '../../../shared/hooks/useAsync.js';

/** A legfrissebb előrejelzés betöltése egy tickerre. */
export function useForecast(ticker) {
  const { forecasts } = useServices();
  return useAsync((signal) => forecasts.getLatest(ticker, { signal }), [forecasts, ticker]);
}
