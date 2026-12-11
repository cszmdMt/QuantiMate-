import { RouterProvider } from 'react-router-dom';
import ErrorBoundary from './providers/ErrorBoundary.jsx';
import { ServiceProvider } from './providers/ServiceProvider.jsx';
import { UserModeProvider } from './providers/UserModeProvider.jsx';
import { router } from './router.jsx';

export default function App() {
  return (
    <ErrorBoundary>
      <ServiceProvider>
        <UserModeProvider>
          <RouterProvider router={router} future={{ v7_startTransition: true }} />
        </UserModeProvider>
      </ServiceProvider>
    </ErrorBoundary>
  );
}
