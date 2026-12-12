import { createBrowserRouter } from 'react-router-dom';
import LandingPage from '../features/landing/pages/LandingPage.jsx';
import DashboardPage from '../features/dashboard/pages/DashboardPage.jsx';
import AlertMonitor from '../features/alerts/components/AlertMonitor.jsx';
import AlertsPage from '../features/alerts/pages/AlertsPage.jsx';
import BacktestPage from '../features/backtest/pages/BacktestPage.jsx';
import BriefingPage from '../features/briefing/pages/BriefingPage.jsx';
import ForecastPage from '../features/forecast/pages/ForecastPage.jsx';
import JournalPage from '../features/journal/pages/JournalPage.jsx';
import LedgerPage from '../features/ledger/pages/LedgerPage.jsx';
import MoodDirector from '../features/mood/components/MoodDirector.jsx';
import CommandPalette from '../features/palette/components/CommandPalette.jsx';
import FirstRunTour from '../features/tour/components/FirstRunTour.jsx';
import RiskToolsPage from '../features/tools/pages/RiskToolsPage.jsx';
import AppLayout from '../shared/layouts/AppLayout.jsx';
import RootLayout from '../shared/layouts/RootLayout.jsx';
import { ROUTES } from './routes.js';

export { ROUTES };

export const router = createBrowserRouter(
  [
    {
      element: <RootLayout />,
      children: [
        { path: ROUTES.landing, element: <LandingPage /> },
        {
          element: (
            <AppLayout
              overlay={
                <>
                  <AlertMonitor />
                  <MoodDirector />
                  <CommandPalette />
                  <FirstRunTour />
                </>
              }
            />
          ),
          children: [
            { path: ROUTES.briefing, element: <BriefingPage /> },
            { path: ROUTES.dashboard, element: <DashboardPage /> },
            { path: ROUTES.forecast, element: <ForecastPage /> },
            { path: ROUTES.backtest, element: <BacktestPage /> },
            { path: ROUTES.ledger, element: <LedgerPage /> },
            { path: ROUTES.tools, element: <RiskToolsPage /> },
            { path: ROUTES.journal, element: <JournalPage /> },
            { path: ROUTES.alerts, element: <AlertsPage /> },
          ],
        },
        { path: '*', element: <LandingPage /> },
      ],
    },
  ],
  {
    future: {
      v7_relativeSplatPath: true,
      v7_fetcherPersist: true,
      v7_normalizeFormMethod: true,
      v7_partialHydration: true,
      v7_skipActionErrorRevalidation: true,
    },
  },
);
