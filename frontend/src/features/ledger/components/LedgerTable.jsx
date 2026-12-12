import { formatPrice, shortHash } from '../../../domain/policies/Formatters.js';

/** A legutóbbi naplóbejegyzések hash-láncolással. */
export default function LedgerTable({ entries }) {
  const recent = [...entries].reverse().slice(0, 30);
  return (
    <div className="qm-ledger__table-wrap">
      <table className="qm-ledger__table">
        <thead>
          <tr>
            <th scope="col">mód</th>
            <th scope="col">target date</th>
            <th scope="col">ticker</th>
            <th scope="col">median</th>
            <th scope="col">90 % band</th>
            <th scope="col">realized</th>
            <th scope="col">hash ← prev</th>
          </tr>
        </thead>
        <tbody>
          {recent.map((entry) => (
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
              <td className="qm-ledger__realized">{entry.isRealized ? formatPrice(entry.realized) : 'pending'}</td>
              <td className="qm-ledger__hash">
                {shortHash(entry.hash, 8)} ← {shortHash(entry.prevHash, 8)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
