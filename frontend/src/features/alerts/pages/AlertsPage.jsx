import { useCallback, useMemo, useState } from 'react';
import { useServices } from '../../../app/providers/ServiceProvider.jsx';
import { useTicker } from '../../../app/providers/TickerProvider.jsx';
import { useClusterSignal } from '../../../app/providers/SceneProvider.jsx';
import { ALERT_KINDS } from '../../../domain/models/AlertRule.js';
import EndpointState from '../../../shared/components/EndpointState.jsx';
import PageHeader from '../../../shared/components/PageHeader.jsx';
import { useAsync } from '../../../shared/hooks/useAsync.js';
import { playSound } from '../../../shared/sound/soundEngine.js';
import { useBrowserNotifications } from '../hooks/useBrowserNotifications.js';
import '../../tools/pages/RiskToolsPage.css';
import '../../journal/pages/JournalPage.css';
import './AlertsPage.css';

const STATUS_TEXT = { triggered: 'JELEZ', quiet: 'CSENDES', no_data: 'NINCS ADAT', disabled: 'KI' };

/** Ajánlott kiinduló szabályok — mind a napi napló valós jeleiből dolgozik. */
const PRESETS = [
  { kind: 'regime_change', threshold: '', channel: 'browser', why: 'kisebb pozíció turbulens piacon' },
  { kind: 'earnings_soon', threshold: '7', channel: 'browser', why: 'a jelentés körüli nagy kilengés előtt' },
  { kind: 'drift_alarm', threshold: '', channel: 'in_app', why: 'amikor a modell kevésbé megbízható' },
  { kind: 'band_breach', threshold: '', channel: 'in_app', why: 'szokatlan napi mozgás után' },
];

/** Figyelőlista és értesítések: a felhasználó dönti el, mire figyeljen a rendszer. */
export default function AlertsPage() {
  const { alerts } = useServices();
  const { ticker } = useTicker();
  const [version, setVersion] = useState(0);
  const rules = useAsync((signal) => alerts.listRules({ signal }), [alerts, version]);
  const evaluation = useAsync((signal) => alerts.evaluate({ signal }).catch(() => null), [alerts, version]);
  const events = useAsync((signal) => alerts.events(15, { signal }).catch(() => []), [alerts, version]);
  const browser = useBrowserNotifications();
  const [draft, setDraft] = useState({ kind: 'regime_change', ticker, threshold: '', channel: 'in_app' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useClusterSignal('ledger', rules.status);

  const run = useCallback(async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setVersion((v) => v + 1);
      playSound('success');
    } catch (caught) {
      setError(caught);
      playSound('error');
    } finally {
      setBusy(false);
    }
  }, []);

  // A szerver kiértékelése az igazság; ha (még) nem érhető el, a szabályok „nincs adat” állapotban látszanak.
  const evaluated = useMemo(() => {
    if (!rules.data) return [];
    const byId = new Map((evaluation.data ?? []).map((item) => [item.rule.id, item]));
    return rules.data.map(
      (rule) => byId.get(rule.id) ?? { rule, status: rule.enabled ? 'no_data' : 'disabled', message: 'A kiértékelés most nem érhető el.' },
    );
  }, [rules.data, evaluation.data]);
  const asOf = evaluation.data?.find((item) => item.asOf)?.asOf ?? null;
  const missingPresets = PRESETS.filter(
    (preset) => !(rules.data ?? []).some((rule) => rule.kind === preset.kind && rule.ticker === ticker),
  );
  const spec = ALERT_KINDS[draft.kind].threshold;

  return (
    <div className="qm-alerts">
      <PageHeader
        eyebrow="WATCHLIST · ALERTS"
        title="Értesíts, ha…"
        description="Válaszd ki, milyen helyzetekben szóljon a rendszer. Csak valós jelre értesít — ha egy adatforrás még nem él, azt őszintén jelzi."
      />

      {rules.status === 'success' && missingPresets.length > 0 && (
        <section className="qm-tool">
          <header className="qm-tool__header">
            <h2>Ajánlott szabályok · {ticker}</h2>
            <p>Egy kattintással felveheted őket; a napi futás esténként kiértékeli és naplózza, ami jelez.</p>
          </header>
          <ul className="qm-alert-presets">
            {missingPresets.map((preset) => (
              <li key={preset.kind}>
                <button
                  type="button"
                  className="qm-alert-kind"
                  disabled={busy}
                  onClick={() => run(() => alerts.create({ kind: preset.kind, ticker, threshold: preset.threshold, channel: preset.channel }))}
                >
                  + {ALERT_KINDS[preset.kind].label}
                  {preset.threshold && ` (${preset.threshold} ${ALERT_KINDS[preset.kind].threshold?.unit ?? ''})`}
                </button>
                <span>{preset.why}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <form
        className="qm-tool"
        onSubmit={(event) => {
          event.preventDefault();
          run(() => alerts.create(draft));
        }}
      >
        <header className="qm-tool__header">
          <h2>Új szabály</h2>
          <p>{ALERT_KINDS[draft.kind].description}</p>
        </header>
        <div className="qm-alert-kinds" role="radiogroup" aria-label="Szabály típusa">
          {Object.entries(ALERT_KINDS).map(([kind, def]) => (
            <button
              key={kind}
              type="button"
              role="radio"
              aria-checked={draft.kind === kind}
              className="qm-alert-kind"
              onClick={() => setDraft((d) => ({ ...d, kind, threshold: '' }))}
            >
              {def.label}
            </button>
          ))}
        </div>
        <div className="qm-fields">
          <label className="qm-field">
            <span>Ticker</span>
            <input value={draft.ticker} maxLength={12} onChange={(e) => setDraft((d) => ({ ...d, ticker: e.target.value }))} />
          </label>
          {spec && (
            <label className="qm-field">
              <span>Küszöb ({spec.unit})</span>
              <input
                inputMode="decimal"
                value={draft.threshold}
                placeholder={spec.placeholder}
                onChange={(e) => setDraft((d) => ({ ...d, threshold: e.target.value }))}
                required
              />
            </label>
          )}
          <div className="qm-field">
            <span>Hogyan szóljunk?</span>
            <div className="qm-segmented" role="group" aria-label="Csatorna">
              <button type="button" aria-pressed={draft.channel === 'in_app'} onClick={() => setDraft((d) => ({ ...d, channel: 'in_app' }))}>
                az alkalmazásban
              </button>
              <button type="button" aria-pressed={draft.channel === 'browser'} onClick={() => setDraft((d) => ({ ...d, channel: 'browser' }))}>
                böngésző-értesítés
              </button>
            </div>
          </div>
        </div>
        {draft.channel === 'browser' && browser.permission !== 'granted' && (
          <p className="qm-alerts__permission">
            {browser.permission === 'unsupported'
              ? 'Ez a böngésző nem támogatja az értesítéseket — az alkalmazáson belül szólunk.'
              : browser.permission === 'denied'
                ? 'A böngésző-értesítést letiltottad; a böngésző beállításaiban engedélyezheted újra.'
                : 'A böngésző-értesítéshez engedély kell.'}{' '}
            {browser.permission === 'default' && (
              <button type="button" className="qm-link-button" onClick={browser.request}>
                engedélyezem
              </button>
            )}
          </p>
        )}
        <div className="qm-trade-form__actions">
          <button type="submit" className="qm-dash-button" disabled={busy}>
            SZABÁLY HOZZÁADÁSA
          </button>
        </div>
        {error && <p className="qm-journal__error">{error.message}</p>}
      </form>

      <section className="qm-tool">
        <header className="qm-tool__header">
          <h2>Szabályaim</h2>
          <p>
            {evaluation.data === null
              ? 'A szerveroldali kiértékelés most nem érhető el.'
              : evaluation.data.length === 0
                ? 'A napi futás esténként kiértékeli az itt felvett szabályokat.'
              : asOf
                ? `Kiértékelve a ${asOf}-i záróár utáni napi napló alapján.`
                : 'Még nincs napi napló a kiértékeléshez.'}
          </p>
        </header>
        {rules.status === 'error' ? (
          <EndpointState status="error" error={rules.error} endpoint="/api/v1/alerts/rules" title="A szabályok nem érhetők el" onRetry={rules.retry} />
        ) : evaluated.length === 0 ? (
          <p className="qm-journal__empty">Még nincs szabály. Kezdd például a „Turbulens piac” figyelésével.</p>
        ) : (
          <ul className="qm-alert-list">
            {evaluated.map(({ rule, status, message }) => (
              <li key={rule.id} className="qm-alert-item" data-status={status}>
                <span className="qm-alert-item__status">{STATUS_TEXT[status]}</span>
                <div className="qm-alert-item__body">
                  <strong>
                    {rule.definition?.label ?? rule.kind} · {rule.ticker}
                    {rule.thresholdLabel && ` · ${rule.thresholdLabel}`}
                  </strong>
                  <span>{message}</span>
                </div>
                <span className="qm-alert-item__channel">{rule.channel === 'browser' ? 'böngésző' : 'alkalmazás'}</span>
                <button type="button" className="qm-link-button" disabled={busy} onClick={() => run(() => alerts.setEnabled(rule.id, !rule.enabled))}>
                  {rule.enabled ? 'kikapcsol' : 'bekapcsol'}
                </button>
                <button type="button" className="qm-link-button" disabled={busy} onClick={() => run(() => alerts.remove(rule.id))}>
                  törlés
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="qm-tool">
        <header className="qm-tool__header">
          <h2>Riasztási napló</h2>
          <p>Amit a napi futás rögzített — szabályonként és naponként legfeljebb egy bejegyzés.</p>
        </header>
        {(events.data ?? []).length === 0 ? (
          <p className="qm-journal__empty">Még nem jelzett egyetlen szabály sem.</p>
        ) : (
          <ul className="qm-alert-list">
            {events.data.map((event) => (
              <li key={event.id} className="qm-alert-item" data-status="triggered">
                <span className="qm-alert-item__status">{event.asOf}</span>
                <div className="qm-alert-item__body">
                  <strong>
                    {event.label} · {event.ticker}
                  </strong>
                  <span>{event.message}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
