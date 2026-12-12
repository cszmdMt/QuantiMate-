/**
 * Piaci jelzések hangja (tiszta JS): két egymást követő napi állapotból
 * (`{ asOf, regime }`) eldönti, van-e mit jelezni.
 *
 *  - `regime`:   a rögzített rezsim megváltozott (ez magában foglalja az új napot is)
 *  - `forecast`: újabb napi előrejelzés készült, a rezsim változatlan
 *
 * Előzmény nélkül (első megnyitás, új ticker) nem jelez: csak a már ismert
 * állapothoz képesti valós változásra szól — kitalált eseményt nem gyárt.
 */

/** @typedef {{ asOf: string|null, regime: string|null }} MarketState */

/** @param {{ asOf?: string|null, regime?: { state?: string|null }|null }|null} briefing */
export function marketState(briefing) {
  if (!briefing?.asOf) return null;
  return Object.freeze({ asOf: String(briefing.asOf), regime: briefing.regime?.state ?? null });
}

/**
 * @param {MarketState|null} previous
 * @param {MarketState|null} current
 * @returns {'regime'|'forecast'|null}
 */
export function marketSignal(previous, current) {
  if (!previous?.asOf || !current?.asOf) return null;
  // Az ISO-dátum (ÉÉÉÉ-HH-NN) szövegként is időrendben hasonlítható.
  if (current.asOf <= previous.asOf) return null;
  if (previous.regime && current.regime && previous.regime !== current.regime) return 'regime';
  return 'forecast';
}
