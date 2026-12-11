import { ValidationError } from '../../core/errors/AppError.js';
import { JournalStats, Trade } from '../../domain/models/Trade.js';

/**
 * API-szerződés — `/api/v1/journal`:
 *   GET  /trades            → [TradeOut]
 *   POST /trades            ← {ticker, side, entry_date, entry_price, quantity, stop_price?, target_price?, notes}
 *   PATCH /trades/{id}/close ← {exit_date, exit_price}
 *   DELETE /trades/{id}
 *   GET  /stats             → StatsOut
 */
export function toTrade(json) {
  if (!json || typeof json.id !== 'number') throw new ValidationError('Hibás ügylet-válasz.');
  return new Trade({
    id: json.id,
    ticker: json.ticker,
    side: json.side,
    entryDate: json.entry_date,
    entryPrice: json.entry_price,
    quantity: json.quantity,
    stopPrice: json.stop_price,
    targetPrice: json.target_price,
    exitDate: json.exit_date,
    exitPrice: json.exit_price,
    notes: json.notes,
    isOpen: json.is_open,
    pnl: json.pnl,
    returnPct: json.return_pct,
    initialRisk: json.initial_risk,
    rMultiple: json.r_multiple,
  });
}

export function toJournalStats(json) {
  return new JournalStats({
    total: json.total,
    open: json.open,
    closed: json.closed,
    wins: json.wins,
    losses: json.losses,
    winRate: json.win_rate,
    totalPnl: json.total_pnl,
    averageR: json.average_r,
    profitFactor: json.profit_factor,
    withStopShare: json.with_stop_share,
    largestLoss: json.largest_loss,
    ruleBreaks: json.rule_breaks,
    notes: json.notes ?? [],
  });
}

const optionalNumber = (value) => {
  const number = Number(String(value ?? '').replace(',', '.'));
  return value === '' || value === null || value === undefined || !Number.isFinite(number) ? null : number;
};

/** Űrlap-piszkozat → API-kérés törzse. */
export function fromTradeDraft(draft) {
  return {
    ticker: draft.ticker.trim(),
    side: draft.side,
    entry_date: draft.entryDate,
    entry_price: optionalNumber(draft.entryPrice),
    quantity: optionalNumber(draft.quantity),
    stop_price: optionalNumber(draft.stopPrice),
    target_price: optionalNumber(draft.targetPrice),
    notes: draft.notes ?? '',
  };
}
