import { useState } from 'react';
import { formatNumber, formatPrice, formatReturn } from '../../../domain/policies/Formatters.js';
import { todayLocalIso } from '../../../shared/localDate.js';

function CloseForm({ trade, busy, onClose, onCancel }) {
  const [exitDate, setExitDate] = useState(todayLocalIso());
  const [exitPrice, setExitPrice] = useState('');
  return (
    <form
      className="qm-close-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await onClose(trade.id, exitDate, exitPrice.replace(',', '.'))) onCancel();
      }}
    >
      <input type="date" value={exitDate} min={trade.entryDate} onChange={(e) => setExitDate(e.target.value)} required />
      <input inputMode="decimal" value={exitPrice} placeholder="kilépési ár" onChange={(e) => setExitPrice(e.target.value)} required />
      <button type="submit" className="qm-dash-button" disabled={busy}>
        LEZÁR
      </button>
      <button type="button" className="qm-link-button" onClick={onCancel}>
        mégse
      </button>
    </form>
  );
}

/** Az ügyletek listája: nyitottak lezárása, eredmény és R-szorzó. */
export default function TradeTable({ trades, busy, onClose, onRemove }) {
  const [closing, setClosing] = useState(null);
  const [confirming, setConfirming] = useState(null);

  if (trades.length === 0) {
    return <p className="qm-journal__empty">Még nincs rögzített ügylet. Kezdd az elsővel — a napló idővel megmutatja a saját mintáidat.</p>;
  }

  return (
    <div className="qm-journal__table-wrap">
      <table className="qm-journal__table">
        <thead>
          <tr>
            <th>belépés</th>
            <th>ticker</th>
            <th>irány</th>
            <th>ár × db</th>
            <th>stop / cél</th>
            <th>kilépés</th>
            <th>eredmény</th>
            <th>R</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {trades.map((trade) => (
            <tr key={trade.id} data-outcome={trade.outcome}>
              <td>{trade.entryDate}</td>
              <td>{trade.ticker}</td>
              <td>{trade.isLong ? 'long' : 'short'}</td>
              <td>
                {formatPrice(trade.entryPrice, '')} × {trade.quantity}
              </td>
              <td className={trade.stopPrice ? '' : 'qm-journal__missing'}>
                {trade.stopPrice ? formatPrice(trade.stopPrice, '') : 'nincs stop'} / {trade.targetPrice ? formatPrice(trade.targetPrice, '') : '—'}
              </td>
              <td>
                {trade.isOpen ? (
                  closing === trade.id ? (
                    <CloseForm trade={trade} busy={busy} onClose={onClose} onCancel={() => setClosing(null)} />
                  ) : (
                    <button type="button" className="qm-link-button" onClick={() => setClosing(trade.id)}>
                      lezárás…
                    </button>
                  )
                ) : (
                  `${trade.exitDate} · ${formatPrice(trade.exitPrice, '')}`
                )}
              </td>
              <td className="qm-journal__pnl">
                {trade.isOpen ? 'nyitott' : `${formatPrice(trade.pnl)} (${formatReturn(trade.returnPct)})`}
              </td>
              <td>{trade.rMultiple === null ? '—' : `${trade.rMultiple > 0 ? '+' : ''}${formatNumber(trade.rMultiple, 1)}R`}</td>
              <td>
                {confirming === trade.id ? (
                  <span className="qm-journal__confirm">
                    biztos?{' '}
                    <button type="button" className="qm-link-button" onClick={() => onRemove(trade.id).then(() => setConfirming(null))}>
                      igen
                    </button>{' '}
                    <button type="button" className="qm-link-button" onClick={() => setConfirming(null)}>
                      nem
                    </button>
                  </span>
                ) : (
                  <button type="button" className="qm-link-button" onClick={() => setConfirming(trade.id)} aria-label={`${trade.ticker} ügylet törlése`}>
                    törlés
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
