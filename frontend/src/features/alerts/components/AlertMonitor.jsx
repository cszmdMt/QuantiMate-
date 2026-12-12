import { useEffect, useMemo, useState } from 'react';
import { useScene } from '../../../app/providers/SceneProvider.jsx';
import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { ROUTES } from '../../../app/routes.js';
import { alertAnnouncement } from '../../../domain/policies/AlertAnnouncement.js';
import { useAsync } from '../../../shared/hooks/useAsync.js';
import { clusterForPath } from '../../../shared/scene/routeClusters.js';
import { announce, playSound } from '../../../shared/sound/soundEngine.js';
import { useBrowserNotifications } from '../hooks/useBrowserNotifications.js';
import './AlertMonitor.css';

const REFRESH_MS = 5 * 60 * 1000;
/** A riasztások fürtje a háttérben (ugyanaz, ahová a Riasztások oldal repül). */
const ALERT_CLUSTER = clusterForPath(ROUTES.alerts);
const SEEN_KEY = 'qm.alerts.seen';
/** A felolvasás a jelzőhang után indul, hogy ne szóljanak egymásra. */
const ANNOUNCE_DELAY_MS = 900;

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
 * Háttérfigyelő: 5 percenként lekéri a szerver kiértékelését, és csak VALÓS jel
 * esetén szól (alkalmazáson belül, illetve engedély esetén a böngészőben).
 * Ugyanazt az értesítést egy munkamenetben csak egyszer mutatja.
 */
export default function AlertMonitor() {
  const { alerts } = useServices();
  const [tick, setTick] = useState(0);
  const [toasts, setToasts] = useState([]);
  const evaluation = useAsync((signal) => alerts.evaluate({ signal }).catch(() => []), [alerts, tick]);
  const { notify } = useBrowserNotifications();
  const { scene } = useScene();

  useEffect(() => {
    const id = window.setInterval(() => setTick((value) => value + 1), REFRESH_MS);
    return () => window.clearInterval(id);
  }, []);

  const triggered = useMemo(() => (evaluation.data ?? []).filter((r) => r.status === 'triggered'), [evaluation.data]);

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
    // Valós, friss riasztásra a háttérben lökéshullám indul a riasztások fürtjéből.
    if (ALERT_CLUSTER) scene?.shockwave(ALERT_CLUSTER);
    playSound('alert');
    // Bekapcsolt felolvasásnál magyarul el is mondja, mi történt (a „látott” jelölés miatt egyszer).
    const text = alertAnnouncement(fresh);
    window.setTimeout(() => announce(text), ANNOUNCE_DELAY_MS);
    setToasts((current) => [...current, ...fresh.map((r) => ({ id: `${r.rule.id}-${Date.now()}`, title: r.rule.definition.label, text: r.message }))]);
  }, [triggered, notify, scene]);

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
