import { useClock } from '../hooks/useClock.js';

const STATUS_TEXT = Object.freeze({
  idle: 'STANDING BY',
  processing: 'PROCESSING',
  launching: 'INITIALISING',
});

/** Középre igazított felső állapotsor élő órával. */
export default function StatusPill({ status }) {
  const time = useClock();
  return (
    <div className="qm-status" data-state={status} role="status" aria-live="polite">
      <span className="qm-status__dot" aria-hidden="true" />
      <span className="qm-status__text">{STATUS_TEXT[status] ?? STATUS_TEXT.idle}</span>
      <span className="qm-status__sep" aria-hidden="true">·</span>
      <span>LIVE</span>
      <span className="qm-status__sep" aria-hidden="true">·</span>
      <time className="qm-status__clock">{time}</time>
    </div>
  );
}
