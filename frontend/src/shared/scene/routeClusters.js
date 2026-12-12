import { ROUTES } from '../../app/routes.js';

/**
 * Útvonalanként a 3D háttér fürtje: ide repül a kamera, és innen „bomlik ki”
 * az oldal. A kezdőoldalnak nincs fürtje (ott a teljes áttekintés látszik).
 */
export const ROUTE_CLUSTERS = Object.freeze({
  [ROUTES.briefing]: 'regimes',
  [ROUTES.dashboard]: 'experiments',
  [ROUTES.forecast]: 'forecast',
  [ROUTES.backtest]: 'backtest',
  [ROUTES.ledger]: 'ledger',
  [ROUTES.tools]: 'backtest',
  [ROUTES.journal]: 'data',
  [ROUTES.alerts]: 'ledger',
});

/** @returns {string|null} a fürt azonosítója, vagy null a kezdőoldalon / ismeretlen útvonalon */
export function clusterForPath(pathname) {
  return ROUTE_CLUSTERS[pathname] ?? null;
}
