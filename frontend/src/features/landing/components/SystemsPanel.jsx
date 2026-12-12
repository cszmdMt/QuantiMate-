import { useState } from 'react';
import { COMPONENT_STATE } from '../../../domain/models/SystemHealth.js';
import { useSystemHealth } from '../../../shared/hooks/useSystemHealth.js';

const STATE_ATTR = Object.freeze({
  [COMPONENT_STATE.live]: 'live',
  [COMPONENT_STATE.onCall]: 'call',
  [COMPONENT_STATE.offline]: 'off',
});

/** Összecsukható jobb oldali taktikai panel a backend valós állapotával. */
export default function SystemsPanel() {
  const [open, setOpen] = useState(true);
  const { health, status } = useSystemHealth();

  const countLabel =
    status === 'loading' ? 'LINKING…' : status === 'offline' ? 'BACKEND OFFLINE' : `${health.linked} LINKED`;

  return (
    <aside className={`qm-systems${open ? '' : ' is-collapsed'}`} aria-label="Systems" data-status={status}>
      <button
        type="button"
        className="qm-systems__header"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span>SYSTEMS</span>
        <span className="qm-systems__count">{countLabel}</span>
        <span className="qm-systems__chevron" aria-hidden="true">
          {open ? '−' : '+'}
        </span>
      </button>
      {open && status === 'online' && (
        <ul className="qm-systems__list">
          {health.components.map((component) => (
            <li key={component.id} className="qm-systems__item" title={component.detail}>
              <span className="qm-systems__name">{component.name}</span>
              <span className="qm-systems__state" data-state={STATE_ATTR[component.state] ?? 'off'}>
                • {component.stateLabel}
              </span>
              {component.needsAttention && <span className="qm-systems__detail">{component.detail}</span>}
            </li>
          ))}
        </ul>
      )}
      {open && status === 'offline' && (
        <p className="qm-systems__hint">
          Start the API: <code>uvicorn app.main:app</code>
        </p>
      )}
    </aside>
  );
}
