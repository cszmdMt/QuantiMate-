import { createBrowserRouter } from 'react-router-dom';
import LandingPage from '../features/landing/pages/LandingPage.jsx';
import DashboardPage from '../features/dashboard/pages/DashboardPage.jsx';
import AppLayout from '../shared/layouts/AppLayout.jsx';
import { ROUTES } from './routes.js';

export { ROUTES };

export const router = createBrowserRouter(
  [
    { path: ROUTES.landing, element: <LandingPage /> },
    {
      element: <AppLayout />,
      children: [{ path: ROUTES.dashboard, element: <DashboardPage /> }],
    },
    { path: '*', element: <LandingPage /> },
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
