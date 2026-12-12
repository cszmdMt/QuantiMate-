import { useMemo, useState } from 'react';
import { formatPrice, shortHash } from '../../../domain/policies/Formatters.js';

const DEFAULT_ROWS = 10;

/** A legutóbbi naplóbejegyzések hash-láncolással; alapból az utolsó 10, szűrhetően. */
export default function LedgerTable({ entries }) {
  const [showAll, setShowAll] = useState(false);
  const [liveOnly, setLiveOnly] = useState(false);
  const filtered = useMemo(() => {
    const newestFirst = [...entries].reverse();
    return liveOnly ? newestFirst.filter((entry) => entry.mode === 'live') : newestFirst;
  }, [entries, liveOnly]);
  const visible = showAll ? filtered : filtered.slice(0, DEFAULT_ROWS);

  return (
    <div className="qm-ledger__table-wrap">
      <div className="qm-ledger__filters">
        <label>
          <input type="checkbox" checked={liveOnly} onChange={(event) => setLiveOnly(event.target.checked)} /> csak élő bejegyzések
        </label>
        <span>
          {visible.length} / {filtered.length} sor
        </span>
      </div>
      {visible.length === 0 ? (
        <p className="qm-ledger__empty">Még nincs élő bejegyzés — az első a következő napi futáskor jön létre.</p>
      ) : (
        <table className="qm-ledger__table">
          <thead>
            <tr>
              <th scope="col">mód</th>
              <th scope="col">célnap</th>
              <th scope="col">ticker</th>
              <th scope="col">induló ár</th>
              <th scope="col">90 % sáv</th>
              <th scope="col">tényleges</th>
              <th scope="col">hash ← előző</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((entry) => (
              <tr key={entry.hash} data-inside={entry.insideBand === null ? 'pending' : String(entry.insideBand)}>
                <td className="qm-ledger__mode" data-mode={entry.mode}>
                  {entry.modeLabel}
                </td>
                <td>{entry.targetDate}</td>
                <td>{entry.ticker}</td>
                <td>{formatPrice(entry.median)}</td>
                <td>
                  {formatPrice(entry.lower)} – {formatPrice(entry.upper)}
                </td>
                <td className="qm-ledger__realized">{entry.isRealized ? formatPrice(entry.realized) : 'függőben'}</td>
                <td className="qm-ledger__hash">
                  {shortHash(entry.hash, 8)} ← {shortHash(entry.prevHash, 8)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {filtered.length > DEFAULT_ROWS && (
        <button type="button" className="qm-link-button qm-ledger__more" onClick={() => setShowAll((value) => !value)}>
          {showAll ? 'kevesebb' : `mind a ${filtered.length} sor mutatása`}
        </button>
      )}
    </div>
  );
}
