import { useCallback, useMemo, useState } from 'react';
import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { dailyVolatilityFromBand } from '../../../domain/policies/PositionSizing.js';
import { useAsync } from '../../../shared/hooks/useAsync.js';

export const VOLATILITY_PRESETS = Object.freeze([
  { id: 'low', label: 'nyugodt', value: 0.01 },
  { id: 'mid', label: 'átlagos', value: 0.02 },
  { id: 'high', label: 'mozgalmas', value: 0.035 },
]);

export const HORIZONS = Object.freeze([1, 5, 21]);

/**
 * A kockázati eszközök közös bemenetei. A volatilitás forrása a modell
 * előrejelzése, ha elérhető; különben a felhasználó által választott érték —
 * a felület mindig kiírja, melyiket használja.
 */
export function useRiskInputs(ticker) {
  const { forecasts } = useServices();
  const forecast = useAsync((signal) => forecasts.getLatest(ticker, { signal }), [forecasts, ticker]);

  // A beírt ár a tickerhez kötött: másik részvényre váltva nem viszünk át rossz árat
  // (pl. NVDA 127 USD → AMD), mert az a pozícióméretet és a naplóba átvitt ügyletet is elrontaná.
  const [priceEntry, setPriceEntry] = useState({ ticker, value: '' });
  const price = priceEntry.ticker === ticker ? priceEntry.value : '';
  const setPrice = useCallback((value) => setPriceEntry({ ticker, value }), [ticker]);
  const [horizon, setHorizon] = useState(5);
  const [manualVolatility, setManualVolatility] = useState(VOLATILITY_PRESETS[1].value);
  const [useModel, setUseModel] = useState(true);

  const modelVolatility = useMemo(() => {
    if (forecast.status !== 'success') return null;
    const horizonForecast = forecast.data.horizons.find((h) => h.horizon === horizon) ?? forecast.data.horizons[0];
    if (!horizonForecast) return null;
    const [lower, upper] = horizonForecast.band90;
    return dailyVolatilityFromBand(lower, upper, horizonForecast.horizon);
  }, [forecast, horizon]);

  const modelAvailable = modelVolatility !== null;
  const volatility = useModel && modelAvailable ? modelVolatility : manualVolatility;
  const numericPrice = Number(String(price).replace(',', '.'));

  return {
    ticker,
    price,
    setPrice,
    numericPrice: numericPrice > 0 ? numericPrice : null,
    horizon,
    setHorizon,
    volatility,
    volatilitySource: useModel && modelAvailable ? 'model' : 'manual',
    modelAvailable,
    modelStatus: forecast.status,
    suggestedPrice: forecast.data?.originPrice ?? null,
    manualVolatility,
    setManualVolatility,
    useModel,
    setUseModel,
  };
}
