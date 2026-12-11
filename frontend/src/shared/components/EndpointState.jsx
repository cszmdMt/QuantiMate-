import { ApiError, NetworkError } from '../../core/errors/AppError.js';
import './EndpointState.css';

/**
 * Egységes betöltési / üres / hibaállapot egy backend-végponthoz.
 * A 404 és 501 azt jelenti, hogy a végpont még nem készült el: ilyenkor
 * kitalált számok helyett a felület vázát és a várható tartalmat mutatjuk.
 */
export default function EndpointState({ status, error, endpoint, title, description, onRetry, children }) {
  if (status === 'loading') {
    return (
      <div className="qm-endpoint" role="status">
        <span className="qm-endpoint__spinner" aria-hidden="true" />
        <span>Connecting to {endpoint}…</span>
      </div>
    );
  }

  const offline = error instanceof NetworkError;
  const notReady = error instanceof ApiError && (error.status === 404 || error.status === 501);
  const label = offline ? 'BACKEND OFFLINE' : notReady ? 'NO DATA YET' : 'REQUEST FAILED';

  return (
    <section className="qm-endpoint qm-endpoint--empty" data-kind={offline ? 'offline' : notReady ? 'pending' : 'error'}>
      <header className="qm-endpoint__header">
        <span className="qm-endpoint__badge">{label}</span>
        <code className="qm-endpoint__route">GET {endpoint}</code>
      </header>
      <h2 className="qm-endpoint__title">{title}</h2>
      <p className="qm-endpoint__text">
        {offline
          ? 'A backend nem érhető el. Indítsd el a backend/ mappából: uvicorn app.main:app --reload'
          : notReady
            ? description
            : error?.message}
      </p>
      {children && <div className="qm-endpoint__preview">{children}</div>}
      {!notReady && onRetry && (
        <button type="button" className="qm-dash-button" onClick={onRetry}>
          RETRY
        </button>
      )}
    </section>
  );
}
