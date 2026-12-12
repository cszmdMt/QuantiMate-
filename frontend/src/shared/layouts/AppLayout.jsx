import { Link, NavLink, Outlet } from 'react-router-dom';
import { useTicker } from '../../app/providers/TickerProvider.jsx';
import { useUserMode } from '../../app/providers/UserModeProvider.jsx';
import { ROUTES } from '../../app/routes.js';
import Disclaimer from '../components/Disclaimer.jsx';
import SoundToggle from '../components/SoundToggle.jsx';
import VisualSettingsMenu from '../components/VisualSettingsMenu.jsx';
import { usePointerEffects } from '../hooks/usePointerEffects.js';
import { playSound } from '../sound/soundEngine.js';
import { useSystemHealth } from '../hooks/useSystemHealth.js';
import '../components/PageHeader.css';
import { VIEW_TRANSITION, transitionStyle } from '../transitions/viewTransitionNames.js';
import RouteStage from './RouteStage.jsx';
import './AppLayout.css';

const NAV_GROUPS = Object.freeze([
  {
    id: 'trade',
    label: null,
    items: [
      { to: ROUTES.briefing, label: 'BRIEFING', accent: '#c084fc' },
      { to: ROUTES.tools, label: 'RISK TOOLS', accent: '#fbbf24' },
      { to: ROUTES.journal, label: 'JOURNAL', accent: '#facc15' },
      { to: ROUTES.alerts, label: 'ALERTS', accent: '#c084fc' },
    ],
  },
  {
    id: 'research',
    label: 'KUTATÁS',
    items: [
      { to: ROUTES.dashboard, label: 'EXPERIMENTS', accent: '#fb7185' },
      { to: ROUTES.forecast, label: 'FORECAST', accent: '#38bdf8' },
      { to: ROUTES.backtest, label: 'BACKTEST', accent: '#fb923c' },
      { to: ROUTES.ledger, label: 'LEDGER', accent: '#4ade80' },
    ],
  },
]);

const API_LABEL = Object.freeze({ loading: 'LINKING', online: 'API ONLINE', offline: 'API OFFLINE' });

/** Az alkalmazás belső oldalainak kerete: felső navigáció + tartalom. */
/** @param {{ overlay?: React.ReactNode }} props — az app réteg által beillesztett globális elemek (pl. értesítések). */
export default function AppLayout({ overlay = null }) {
  const { status } = useSystemHealth();
  const { isExpert, toggle } = useUserMode();
  const { ticker, tickers, select } = useTicker();
  usePointerEffects();

  return (
    <div className="qm-app">
      <header className="qm-app__bar">
        <Link to={ROUTES.landing} viewTransition className="qm-app__brand" aria-label="Vissza a kezdőoldalra">
          <span className="qm-app__brand-mark" aria-hidden="true" />
          <span style={transitionStyle(VIEW_TRANSITION.brand)}>QUANTIMATE</span>
        </Link>
        <nav className="qm-app__nav" aria-label="Fő navigáció" data-expert={isExpert}>
          {NAV_GROUPS.map((group) => (
            <div key={group.id} className="qm-app__group" data-group={group.id}>
              {group.label && <span className="qm-app__group-label">{group.label}</span>}
              {group.items.map((item) => (
                <NavLink key={item.to} to={item.to} viewTransition className="qm-app__link" style={{ '--accent': item.accent }}>
                  {({ isActive }) => (
                    <>
                      {item.label}
                      {/* Egyetlen jelző: oldalváltáskor átcsúszik az új menüpont alá. */}
                      {isActive && <i className="qm-app__indicator" style={transitionStyle(VIEW_TRANSITION.navIndicator)} aria-hidden="true" />}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        {tickers.length > 1 && (
          <label className="qm-app__ticker" title="Melyik részvényt mutassa az alkalmazás">
            <span className="qm-visually-hidden">Részvény</span>
            <select
              value={ticker}
              onChange={(event) => {
                select(event.target.value);
                playSound('tick');
              }}
            >
              {tickers.map((item) => (
                <option key={item.ticker} value={item.ticker}>
                  {item.ticker}
                  {item.asOf ? '' : ' (még nincs adat)'}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          type="button"
          className="qm-app__mode"
          onClick={() => {
            toggle();
            playSound('tick');
          }}
          aria-pressed={isExpert}
          title={isExpert ? 'Haladó nézet: minden részlet látszik' : 'Kezdő nézet: magyarázatokkal, kevesebb részlettel'}
        >
          <span data-active={!isExpert}>KEZDŐ</span>
          <span data-active={isExpert}>HALADÓ</span>
        </button>
        <VisualSettingsMenu>
          <SoundToggle />
        </VisualSettingsMenu>
        <span className="qm-app__api" data-status={status} role="status">
          <i aria-hidden="true" />
          {API_LABEL[status]}
        </span>
      </header>
      <main className="qm-app__content">
        <RouteStage>
          <Outlet />
        </RouteStage>
        <Disclaimer />
      </main>
      {overlay}
    </div>
  );
}
