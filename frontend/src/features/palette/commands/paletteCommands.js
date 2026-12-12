import { Command } from '../../../core/commands/CommandRegistry.js';
import { QUALITY_ORDER, qualityProfile } from '../../../core/quality/QualityProfiles.js';
import { ROUTES } from '../../../app/routes.js';
import { clusterForPath } from '../../../shared/scene/routeClusters.js';

/**
 * A paletta parancsforrásai (Factory függvények, React nélkül): a hívó adja a
 * mellékhatásokat (navigálás, tickerváltás stb.), a gyár csak Command-okat épít.
 */

export const PALETTE_SECTIONS = Object.freeze({
  navigation: 'Ugrás',
  ticker: 'Ticker',
  settings: 'Beállítás',
});

const PAGES = Object.freeze([
  { path: ROUTES.briefing, title: 'Napi összefoglaló', keywords: ['briefing', 'ma', 'helyzet', 'tartomány'] },
  { path: ROUTES.tools, title: 'Kockázati eszközök', keywords: ['risk tools', 'pozíció', 'stop-loss', 'méretezés'] },
  { path: ROUTES.journal, title: 'Kereskedési napló', keywords: ['journal', 'ügylet', 'fegyelem'] },
  { path: ROUTES.alerts, title: 'Riasztások', keywords: ['alerts', 'értesítés', 'drift'] },
  { path: ROUTES.dashboard, title: 'Kísérletek', keywords: ['experiments', 'V8', 'galaxis', 'walk-forward'] },
  { path: ROUTES.forecast, title: 'Előrejelzés', keywords: ['forecast', 'alagút', 'sáv', 'horizont'] },
  { path: ROUTES.backtest, title: 'Backtest', keywords: ['tőkegörbe', 'sharpe', 'drawdown'] },
  { path: ROUTES.ledger, title: 'Előrejelzési napló', keywords: ['ledger', 'hash', 'lánc', 'lefedettség'] },
  { path: ROUTES.landing, title: 'Kezdőoldal', keywords: ['landing', 'home', 'neurális'] },
]);

/** @param {{ navigate: (path: string) => void, pathname: string }} deps */
export function navigationCommands({ navigate, pathname }) {
  return PAGES.map(
    (page) =>
      new Command({
        id: `nav:${page.path}`,
        title: page.title,
        section: PALETTE_SECTIONS.navigation,
        keywords: page.keywords,
        hint: page.path,
        cluster: clusterForPath(page.path),
        active: page.path === pathname,
        run: () => navigate(page.path),
      }),
  );
}

/** @param {{ tickers: { ticker: string, as_of?: string|null, asOf?: string|null }[], current: string, select: (t: string) => void }} deps */
export function tickerCommands({ tickers, current, select }) {
  return tickers.map(
    (item) =>
      new Command({
        id: `ticker:${item.ticker}`,
        title: `Váltás: ${item.ticker}`,
        section: PALETTE_SECTIONS.ticker,
        keywords: [item.ticker, 'részvény', 'ticker'],
        hint: item.asOf ?? item.as_of ?? 'még nincs előrejelzés',
        active: item.ticker === current,
        run: () => select(item.ticker),
      }),
  );
}

/**
 * @param {{ preference: string, setPreference: (p: string) => void, isExpert: boolean, toggleMode: () => void,
 *           restartTour?: () => void }} deps
 */
export function settingsCommands({ preference, setPreference, isExpert, toggleMode, restartTour = null }) {
  const quality = ['auto', ...QUALITY_ORDER].map(
    (value) =>
      new Command({
        id: `quality:${value}`,
        title: `Vizuál: ${value === 'auto' ? 'automatikus' : qualityProfile(value).label.toLowerCase()}`,
        section: PALETTE_SECTIONS.settings,
        keywords: ['minőség', 'grafika', 'quality', value],
        active: value === preference,
        run: () => setPreference(value),
      }),
  );
  const mode = new Command({
    id: 'mode:toggle',
    title: isExpert ? 'Kezdő mód bekapcsolása' : 'Haladó mód bekapcsolása',
    section: PALETTE_SECTIONS.settings,
    keywords: ['mód', 'kezdő', 'haladó', 'expert', 'beginner'],
    run: toggleMode,
  });
  const tour = restartTour
    ? [
        new Command({
          id: 'tour:restart',
          title: 'Bemutató újraindítása',
          section: PALETTE_SECTIONS.settings,
          keywords: ['tour', 'súgó', 'segítség', 'körút', 'help'],
          run: restartTour,
        }),
      ]
    : [];
  return [mode, ...tour, ...quality];
}
