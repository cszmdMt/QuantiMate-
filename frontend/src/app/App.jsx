import { RouterProvider } from 'react-router-dom';
import ErrorBoundary from './providers/ErrorBoundary.jsx';
import { router } from './router.jsx';

export default function App() {
  return (
    <ErrorBoundary>
      <RouterProvider router={router} future={{ v7_startTransition: true }} />
    </ErrorBoundary>
  );
}
