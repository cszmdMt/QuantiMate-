/**
 * A View Transitions API „közös elemeinek” nevei egy helyen (Factory).
 * Az azonos nevű elem az előző és a következő oldalon egymásba alakul
 * (pozíció, méret és tartalom szerint). Egy oldalon egy név csak egyszer szerepelhet.
 */
export const VIEW_TRANSITION = Object.freeze({
  stage: 'qm-stage',
  brand: 'qm-brand',
  navIndicator: 'qm-nav-indicator',
  pageTitle: 'qm-page-title',
});

/** Egy előrejelzési horizont kártyája (Briefing tartománykártya ↔ Forecast horizontkártya). */
export function horizonTransitionName(horizon) {
  const days = Number.parseInt(horizon, 10);
  return Number.isFinite(days) && days > 0 ? `qm-horizon-${days}` : 'none';
}

/** Inline stílus egy közös elemhez (React `style` propnak). */
export function transitionStyle(name) {
  return { viewTransitionName: name };
}
