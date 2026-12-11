import { NetworkError } from '../../../core/errors/AppError.js';

/** Betöltési és hibaállapot a dashboardon (backend nem fut, üres adat stb.). */
export default function DashboardState({ status, error, onRetry }) {
  if (status === 'loading') {
    return (
      <div className="qm-dash-state" role="status">
        <span className="qm-dash-state__spinner" aria-hidden="true" />
        Loading published experiments…
      </div>
    );
  }
  const offline = error instanceof NetworkError;
  return (
    <div className="qm-dash-state qm-dash-state--error" role="alert">
      <strong>{offline ? 'BACKEND OFFLINE' : 'REQUEST FAILED'}</strong>
      <p>
        {offline ? (
          <>
            Indítsd el a backendet a <code>backend/</code> mappából: <code>uvicorn app.main:app --reload</code>
          </>
        ) : (
          error?.message
        )}
      </p>
      <button type="button" className="qm-dash-button" onClick={onRetry}>
        RETRY
      </button>
    </div>
  );
}
