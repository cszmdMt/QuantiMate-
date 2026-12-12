import { formatNumber, formatRate } from '../../../domain/policies/Formatters.js';
import { PSI_THRESHOLDS } from '../../../domain/policies/RiskSeverityPolicy.js';
import DecodeText from '../../../shared/components/DecodeText.jsx';
import Term from '../../../shared/components/Term.jsx';

const SEVERITY_TEXT = { ok: 'STABLE', watch: 'WATCH', alert: 'ALERT', unknown: 'N/A' };

/** Lánc-integritás, sáv-lefedettség és PSI drift három kártyán. */
export default function LedgerStatusCards({ ledger }) {
  const { integrity, coverage, coverageRetro, drift, volatilityEvaluation } = ledger;
  const nominal = Math.round((coverage?.nominal ?? coverageRetro?.nominal ?? 0.9) * 100);
  return (
    <section className="qm-ledger__cards">
      <article className="qm-ledger-card" data-severity={ledger.isIntact ? 'ok' : 'alert'}>
        <span className="qm-ledger-card__label">hash chain</span>
        <DecodeText className="qm-ledger-card__value" value={ledger.isIntact ? 'INTACT' : 'BROKEN'} />
        <span className="qm-ledger-card__detail">
          {integrity.records} records
          {!ledger.isIntact && ` · broken at #${integrity.brokenAt} (${integrity.reason})`}
        </span>
      </article>
      <article className="qm-ledger-card" data-severity={ledger.coverageSeverity}>
        <span className="qm-ledger-card__label">
          {nominal} % band <Term id="coverage">coverage</Term> · élő
        </span>
        <DecodeText className="qm-ledger-card__value" value={coverage ? formatRate(coverage.rate) : '—'} />
        <span className="qm-ledger-card__detail">
          {coverage?.ci
            ? `Wilson 95 % CI ${formatRate(coverage.ci[0])} – ${formatRate(coverage.ci[1])} · n=${coverage.realized}`
            : 'még nincs élő visszamérés'}
          {coverageRetro && ` · visszamenőleg: ${formatRate(coverageRetro.rate)} (n=${coverageRetro.realized})`}
        </span>
      </article>
      <article className="qm-ledger-card" data-severity={ledger.psiSeverity}>
        <span className="qm-ledger-card__label">
          feature <Term id="drift">drift</Term> (PSI)
        </span>
        <span className="qm-ledger-card__value">
          <DecodeText value={formatNumber(drift?.psi, 3)} /> <small>{SEVERITY_TEXT[ledger.psiSeverity]}</small>
        </span>
        <span className="qm-ledger-card__detail">
          watch ≥ {PSI_THRESHOLDS.watch} · alert &gt; {PSI_THRESHOLDS.alert}
        </span>
      </article>
      <article className="qm-ledger-card" data-severity={ledger.volatilityWinner === 'model' ? 'ok' : ledger.volatilityWinner ? 'watch' : 'none'}>
        <span className="qm-ledger-card__label">
          <Term id="volatility">ingadozás</Term>: LightGBM vs EWMA · élő QLIKE
        </span>
        <span className="qm-ledger-card__value">
          {ledger.volatilityWinner === null
            ? '—'
            : `${formatNumber(volatilityEvaluation.qlikeModel, 3)} / ${formatNumber(volatilityEvaluation.qlikeEwma, 3)}`}
        </span>
        <span className="qm-ledger-card__detail">
          {ledger.volatilityWinner === null
            ? 'még nincs élő összevetés — az első lezárt napok után jelenik meg'
            : `kisebb a jobb · n=${volatilityEvaluation.n} · a napok ${formatRate(volatilityEvaluation.modelBetterShare)}-án a LightGBM volt pontosabb`}
        </span>
      </article>
    </section>
  );
}
