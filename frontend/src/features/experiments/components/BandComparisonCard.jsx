import {
  formatLoss,
  formatRate,
  formatSignedLoss,
  formatSignedRate,
} from '../../../domain/policies/Formatters.js';
import PairLossChart, { SERIES_COLORS } from './PairLossChart.jsx';

/** Egy sáv (célváltozó × horizont) V8 vs. V8.5 összevetése. */
export default function BandComparisonCard({ band, versions }) {
  const verdict = band.isTie ? 'TIE' : `${band.lowerLossVersion} LOWER`;

  return (
    <article className="qm-band" data-target={band.target}>
      <header className="qm-band__header">
        <div>
          <h3 className="qm-band__title">{band.title}</h3>
          <p className="qm-band__metric">{band.lossMetric} · lower is better</p>
        </div>
        <span className="qm-band__verdict" data-tie={band.isTie}>
          {verdict}
        </span>
      </header>

      <table className="qm-band__table">
        <thead>
          <tr>
            <th scope="col">version</th>
            <th scope="col">mean loss</th>
            <th scope="col" title="Relatív javulás a referenciához képest (pozitív = jobb)">gain vs ref</th>
            <th scope="col">beats ref</th>
          </tr>
        </thead>
        <tbody>
          {versions.map((version) => {
            const metrics = band.metricsFor(version);
            if (!metrics) return null;
            return (
              <tr key={version} data-best={band.lowerLossVersion === version}>
                <th scope="row" style={{ color: SERIES_COLORS[version] }}>
                  {version}
                </th>
                <td>{formatLoss(metrics.meanLoss, band.lossMetric)}</td>
                <td>{formatSignedRate(metrics.improvementVsReference)}</td>
                <td>{formatRate(metrics.referenceWinRate)}</td>
              </tr>
            );
          })}
          <tr className="qm-band__reference">
            <th scope="row">REF</th>
            <td>{formatLoss(band.versions[0]?.meanReferenceLoss, band.lossMetric)}</td>
            <td colSpan={2}>{band.target === 'price' ? 'naive last close' : 'EWMA variance'}</td>
          </tr>
        </tbody>
      </table>

      <p className="qm-band__delta">
        Δ {versions.at(-1)} − {versions[0]}: <strong>{formatSignedLoss(band.lossDelta, band.lossMetric)}</strong>
        {band.relativeDelta !== null && <span> ({formatSignedRate(band.relativeDelta)})</span>}
      </p>

      <PairLossChart band={band} versions={versions} />
    </article>
  );
}
