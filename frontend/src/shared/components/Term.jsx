import { useId, useState } from 'react';
import { useUserMode } from '../../app/providers/UserModeProvider.jsx';
import { glossaryEntry } from '../../domain/policies/Glossary.js';
import './Term.css';

/**
 * Szakkifejezés magyarázattal: rámutatásra / fókuszra buborékban mutatja a
 * fogalomtár szövegét. Kezdő módban egy kis „i” jel is jelzi, hogy van magyarázat.
 */
export default function Term({ id, children }) {
  const entry = glossaryEntry(id);
  const { isExpert } = useUserMode();
  const [open, setOpen] = useState(false);
  const tipId = useId();
  if (!entry) return children ?? null;

  return (
    <span
      className="qm-term"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <span
        className="qm-term__text"
        tabIndex={0}
        aria-describedby={tipId}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        {children ?? entry.term}
        {!isExpert && <span className="qm-term__mark" aria-hidden="true">i</span>}
      </span>
      <span id={tipId} role="tooltip" className="qm-term__tip" data-open={open}>
        <strong>{entry.term}</strong>
        <span>{isExpert ? entry.short : entry.long}</span>
      </span>
    </span>
  );
}
