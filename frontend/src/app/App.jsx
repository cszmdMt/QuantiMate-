import { RouterProvider } from 'react-router-dom';
import ErrorBoundary from './providers/ErrorBoundary.jsx';
import { QualityProvider } from './providers/QualityProvider.jsx';
import { ServiceProvider } from './providers/ServiceProvider.jsx';
import { TickerProvider } from './providers/TickerProvider.jsx';
import { UserModeProvider } from './providers/UserModeProvider.jsx';
import { router } from './router.jsx';

export default function App() {
  return (
    <ErrorBoundary>
      <QualityProvider>
        <ServiceProvider>
          <UserModeProvider>
            <TickerProvider>
              <RouterProvider router={router} future={{ v7_startTransition: true }} />
            </TickerProvider>
          </UserModeProvider>
        </ServiceProvider>
      </QualityProvider>
    </ErrorBoundary>
  );
}
