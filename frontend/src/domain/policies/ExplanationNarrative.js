/**
 * A modell jellemzőcsoportjainak köznyelvi magyarázata (tiszta JS).
 * Ugyanezek a csoportnevek szerepelnek a közzétett modellválasztásokban
 * (`selected_arm`) és a magyarázó (MDA / TreeSHAP) kimenetben is.
 */
export const FEATURE_GROUPS = Object.freeze({
  earnings: { label: 'gyorsjelentés', why: 'a közelgő vagy friss gyorsjelentés', effect: 'a jelentés körül a kilengés jellemzően megnő' },
  insider: { label: 'bennfentes ügyletek', why: 'a vezetők és bennfentesek vételei/eladásai', effect: 'szokatlan bennfentes aktivitás nagyobb mozgást jelezhet' },
  short_interest: { label: 'short interest', why: 'a shortolt részvények aránya', effect: 'magas short arány hirtelen, nagy mozgásokra hajlamosít' },
  short_volume: { label: 'short forgalom', why: 'a napi short forgalom', effect: 'a short nyomás változása a kilengést is befolyásolja' },
  epu_trade: { label: 'kereskedelempolitikai bizonytalanság', why: 'a kereskedelempolitikai bizonytalansági index (EPU)', effect: 'vámok, exportkorlátok körüli hírek a chipgyártókat erősen mozgatják' },
  generic_nvda: { label: 'általános piaci jellemzők', why: 'az ár- és forgalomalapú technikai jellemzők', effect: 'a közelmúlt mozgása előrevetíti a közeljövő ingadozását' },
  pooled: { label: 'több részvény közös mintája', why: 'hasonló részvények közös viselkedése', effect: 'a szektor együttmozgása a kockázatot is együtt mozgatja' },
  all_available: { label: 'minden jellemző', why: 'az összes elérhető jellemző együtt', effect: 'egyetlen tényező sem dominál' },
  baseline: { label: 'alapjellemzők', why: 'az alapvető ár- és volatilitásjellemzők', effect: 'a friss ingadozás a legjobb rövid távú jelzés' },
  ewma: { label: 'EWMA referencia', why: 'a súlyozott múltbeli ingadozás', effect: 'a modell itt nem talált jobbat az egyszerű referenciánál' },
  har: { label: 'HAR referencia', why: 'a napi/heti/havi ingadozás egyszerű modellje', effect: 'a modell itt nem talált jobbat az egyszerű referenciánál' },
  naive: { label: 'naiv referencia', why: '„holnap is annyi lesz, mint ma”', effect: 'a modell itt nem talált jobbat a legegyszerűbb becslésnél' },
});

export function featureGroup(id) {
  return FEATURE_GROUPS[id] ?? { label: id.replace(/_/g, ' '), why: id.replace(/_/g, ' '), effect: '' };
}

/**
 * Élő magyarázat (ha a backend adja) → mondatok a legerősebb tényezőkről.
 * @param {{ drivers: { group: string, importance: number, direction: 'up'|'down' }[] }} explanation
 */
export function narrateDrivers(explanation, limit = 3) {
  const total = explanation.drivers.reduce((sum, d) => sum + Math.max(0, d.importance), 0) || 1;
  return [...explanation.drivers]
    .sort((a, b) => b.importance - a.importance)
    .slice(0, limit)
    .map((driver) => {
      const group = featureGroup(driver.group);
      const share = Math.round((Math.max(0, driver.importance) / total) * 100);
      const verb = driver.direction === 'up' ? 'növeli' : 'csökkenti';
      return { group: driver.group, share, text: `${group.why[0].toUpperCase()}${group.why.slice(1)} ${verb} a várható ingadozást (a becslés kb. ${share} %-át adja).` };
    });
}

/**
 * Közzétett modellválasztásokból levont, valós tanulság egy sávra:
 * melyik jellemzőcsoportot választotta leggyakrabban a modell.
 * @param {import('../models/ModelSelection.js').BandSelection} band
 */
export function narrateSelection(band, version) {
  const selection = band.version(version);
  if (!selection || selection.arms.length === 0) return null;
  const top = selection.arms[0];
  const group = featureGroup(top.name);
  const share = Math.round((top.runs / selection.runs) * 100);
  const isReference = ['naive', 'ewma', 'har'].includes(top.name);
  return {
    group: top.name,
    share,
    text: isReference
      ? `${band.title}: a futások ${share} %-ában a ${group.label} nyert — ${group.effect}.`
      : `${band.title}: a futások ${share} %-ában a(z) ${group.label} jellemzői adták a legjobb becslést — ${group.effect}.`,
  };
}
