import { useEffect, useMemo, useState } from 'react';
import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { evaluateAlerts } from '../../../domain/models/AlertRule.js';
import { useAsync } from '../../../shared/hooks/useAsync.js';
import { useBrowserNotifications } from '../hooks/useBrowserNotifications.js';
import { useMarketSignals } from '../hooks/useMarketSignals.js';
import './AlertMonitor.css';

const REFRESH_MS = 5 * 60 * 1000;
const SEEN_KEY = 'qm.alerts.seen';

function readSeen() {
  try {
    return new Set(JSON.parse(window.sessionStorage.getItem(SEEN_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}

function writeSeen(seen) {
  try {
    window.sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen]));
  } catch {
    // tárolás nélkül legfeljebb újra megjelenik ugyanaz az értesítés
  }
}

/**
 * Háttérfigyelő: 5 percenként kiértékeli a szabályokat, és csak VALÓS jel
 * esetén szól (alkalmazáson belül, illetve engedély esetén a böngészőben).
 * Ugyanazt az értesítést egy munkamenetben csak egyszer mutatja.
 */
export default function AlertMonitor() {
  const { alerts } = useServices();
  const [tick, setTick] = useState(0);
  const [toasts, setToasts] = useState([]);
  const rules = useAsync((signal) => alerts.listRules({ signal }).catch(() => []), [alerts, tick]);
  const { signals, loading } = useMarketSignals('NVDA', tick);
  const { notify } = useBrowserNotifications();

  useEffect(() => {
    const id = window.setInterval(() => setTick((value) => value + 1), REFRESH_MS);
    return () => window.clearInterval(id);
  }, []);

  const triggered = useMemo(
    () => (loading || !rules.data ? [] : evaluateAlerts(rules.data, signals).filter((r) => r.status === 'triggered')),
    [loading, rules.data, signals],
  );

  useEffect(() => {
    if (triggered.length === 0) return;
    const seen = readSeen();
    const fresh = triggered.filter((result) => !seen.has(`${result.rule.id}:${result.message}`));
    if (fresh.length === 0) return;
    for (const result of fresh) {
      seen.add(`${result.rule.id}:${result.message}`);
      if (result.rule.channel === 'browser') notify(`QuantiMate · ${result.rule.definition.label}`, result.message);
    }
    writeSeen(seen);
    setToasts((current) => [...current, ...fresh.map((r) => ({ id: `${r.rule.id}-${Date.now()}`, title: r.rule.definition.label, text: r.message }))]);
  }, [triggered, notify]);

  if (toasts.length === 0) return null;
  return (
    <div className="qm-toasts" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className="qm-toast">
          <strong>{toast.title}</strong>
          <span>{toast.text}</span>
          <button type="button" aria-label="Bezárás" onClick={() => setToasts((current) => current.filter((t) => t.id !== toast.id))}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
