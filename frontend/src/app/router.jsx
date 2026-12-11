import { createBrowserRouter } from 'react-router-dom';
import LandingPage from '../features/landing/pages/LandingPage.jsx';
import DashboardPage from '../features/dashboard/pages/DashboardPage.jsx';

export const ROUTES = Object.freeze({
  landing: '/',
  dashboard: '/dashboard',
});

export const router = createBrowserRouter([
  { path: ROUTES.landing, element: <LandingPage /> },
  { path: ROUTES.dashboard, element: <DashboardPage /> },
  { path: '*', element: <LandingPage /> },
]);
