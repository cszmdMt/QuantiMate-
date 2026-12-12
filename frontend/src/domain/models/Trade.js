/** A felhasználó saját ügyletei és a napló összesítése (tiszta JS). */

export class Trade {
  constructor(props) {
    Object.assign(this, props);
    Object.freeze(this);
  }

  get isLong() {
    return this.side === 'long';
  }

  get outcome() {
    if (this.isOpen) return 'open';
    if (this.pnl > 0) return 'win';
    if (this.pnl < 0) return 'loss';
    return 'flat';
  }

  /** Nyitott ügyletnél a stop és a cél közti helyzet egy adott árnál (0 = stop, 1 = cél). */
  progressAt(price) {
    if (!this.isOpen || !this.stopPrice || !this.targetPrice || !(price > 0)) return null;
    return (price - this.stopPrice) / (this.targetPrice - this.stopPrice);
  }
}

export class JournalStats {
  constructor(props) {
    Object.assign(this, props);
    Object.freeze(this);
  }

  get hasClosedTrades() {
    return this.closed > 0;
  }
}

/** A felhasználó HELYI mai dátuma `YYYY-MM-DD` formában (a `toISOString` UTC-t adna). */
function todayLocal() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Új ügylet űrlapjának kezdőértéke (opcionálisan a kockázati eszközökből átvéve). */
export function emptyTradeDraft(overrides = {}) {
  return {
    ticker: 'NVDA',
    side: 'long',
    entryDate: todayLocal(),
    entryPrice: '',
    quantity: '',
    stopPrice: '',
    targetPrice: '',
    notes: '',
    ...overrides,
  };
}

const USER_FIELDS = ['entryPrice', 'quantity', 'stopPrice', 'targetPrice', 'notes'];

/**
 * A fejlécben választott tickert az űrlapra viszi — de CSAK érintetlen űrlapon:
 * egy félig kitöltött ügylet tickerét nem írjuk át a felhasználó feje fölött.
 */
export function syncDraftTicker(draft, ticker) {
  if (!ticker || draft.ticker === ticker) return draft;
  const pristine = USER_FIELDS.every((field) => String(draft[field] ?? '').trim() === '');
  return pristine ? { ...draft, ticker } : draft;
}
