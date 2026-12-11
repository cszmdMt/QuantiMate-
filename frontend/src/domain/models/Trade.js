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

/** Új ügylet űrlapjának kezdőértéke (opcionálisan a kockázati eszközökből átvéve). */
export function emptyTradeDraft(overrides = {}) {
  return {
    ticker: 'NVDA',
    side: 'long',
    entryDate: new Date().toISOString().slice(0, 10),
    entryPrice: '',
    quantity: '',
    stopPrice: '',
    targetPrice: '',
    notes: '',
    ...overrides,
  };
}
