import { useState } from 'react';

/**
 * A QuantiMate rendszerelemei. A jelzők jelenleg a kezdőoldal díszítő
 * elemei — a valós állapotot majd a backend health végpontja adja.
 */
const SYSTEMS = Object.freeze([
  { name: 'market data', state: 'LIVE' },
  { name: 'macro feed', state: 'LIVE' },
  { name: 'sec edgar', state: 'ON CALL' },
  { name: 'gemini sentiment', state: 'ON CALL' },
  { name: 'regime engine', state: 'LIVE' },
  { name: 'gbdt ensemble', state: 'LIVE' },
  { name: 'conformal bands', state: 'LIVE' },
  { name: 'backtest engine', state: 'ON CALL' },
  { name: 'live ledger', state: 'LIVE' },
  { name: 'drift monitor', state: 'LIVE' },
]);

/** Összecsukható jobb oldali taktikai panel. */
export default function SystemsPanel() {
  const [open, setOpen] = useState(true);
  return (
    <aside className={`qm-systems${open ? '' : ' is-collapsed'}`} aria-label="Systems">
      <button
        type="button"
        className="qm-systems__header"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span>SYSTEMS</span>
        <span className="qm-systems__count">{SYSTEMS.length} LINKED</span>
        <span className="qm-systems__chevron" aria-hidden="true">
          {open ? '−' : '+'}
        </span>
      </button>
      {open && (
        <ul className="qm-systems__list">
          {SYSTEMS.map((system) => (
            <li key={system.name} className="qm-systems__item">
              <span className="qm-systems__name">{system.name}</span>
              <span className="qm-systems__state" data-state={system.state === 'LIVE' ? 'live' : 'call'}>
                • {system.state}
              </span>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
