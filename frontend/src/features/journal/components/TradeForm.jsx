import { useEffect, useState } from 'react';
import { emptyTradeDraft, syncDraftTicker } from '../../../domain/models/Trade.js';
import Term from '../../../shared/components/Term.jsx';

/** Új ügylet rögzítése. A stop-loss megadása erősen ajánlott — enélkül a kockázat nem mérhető. */
export default function TradeForm({ initialDraft, defaultTicker, busy, onSubmit }) {
  const [draft, setDraft] = useState(() => emptyTradeDraft({ ...(defaultTicker ? { ticker: defaultTicker } : {}), ...(initialDraft ?? {}) }));
  useEffect(() => {
    if (initialDraft) setDraft(emptyTradeDraft(initialDraft));
  }, [initialDraft]);
  // a fejlécben választott részvény — érintetlen űrlapon átvesszük, félig kitöltöttön nem
  useEffect(() => {
    setDraft((current) => syncDraftTicker(current, defaultTicker));
  }, [defaultTicker]);

  const set = (field) => (event) => setDraft((current) => ({ ...current, [field]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault();
    if (await onSubmit(draft)) setDraft(emptyTradeDraft({ ticker: draft.ticker }));
  };

  return (
    <form className="qm-tool qm-trade-form" onSubmit={submit}>
      <header className="qm-tool__header">
        <h2>Új ügylet</h2>
        <p>Rögzítsd a belépést most, a kilépést később a listában.</p>
      </header>
      <div className="qm-fields">
        <label className="qm-field">
          <span>Ticker</span>
          <input value={draft.ticker} onChange={set('ticker')} maxLength={12} required />
        </label>
        <div className="qm-field">
          <span>Irány</span>
          <div className="qm-segmented" role="group" aria-label="Irány">
            {[
              ['long', 'VÉTEL (long)'],
              ['short', 'ELADÁS (short)'],
            ].map(([value, label]) => (
              <button key={value} type="button" aria-pressed={draft.side === value} onClick={() => setDraft((d) => ({ ...d, side: value }))}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <label className="qm-field">
          <span>Belépés napja</span>
          <input type="date" value={draft.entryDate} onChange={set('entryDate')} required />
        </label>
        <label className="qm-field">
          <span>Belépési ár (USD)</span>
          <input inputMode="decimal" value={draft.entryPrice} onChange={set('entryPrice')} required />
        </label>
        <label className="qm-field">
          <span>Mennyiség (db)</span>
          <input inputMode="decimal" value={draft.quantity} onChange={set('quantity')} required />
        </label>
        <label className="qm-field">
          <span>
            <Term id="stopLoss">Stop-loss</Term> (USD)
          </span>
          <input inputMode="decimal" value={draft.stopPrice} onChange={set('stopPrice')} placeholder="ajánlott" />
        </label>
        <label className="qm-field">
          <span>Célár (USD)</span>
          <input inputMode="decimal" value={draft.targetPrice} onChange={set('targetPrice')} placeholder="opcionális" />
        </label>
        <label className="qm-field qm-field--wide">
          <span>Miért lépek be? (jegyzet)</span>
          <input value={draft.notes} onChange={set('notes')} maxLength={2000} placeholder="pl. gyorsjelentés előtti kisebb pozíció" />
        </label>
      </div>
      <div className="qm-trade-form__actions">
        <button type="submit" className="qm-dash-button" disabled={busy}>
          {busy ? 'MENTÉS…' : 'RÖGZÍTÉS'}
        </button>
      </div>
    </form>
  );
}
