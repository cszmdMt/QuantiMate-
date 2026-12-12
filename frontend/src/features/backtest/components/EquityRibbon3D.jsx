import DataCanvas from '../../../shared/components/DataCanvas.jsx';
import { EquityRibbonVisual } from '../../../shared/scene/visuals/EquityRibbonVisual.js';

const createVisual = () => new EquityRibbonVisual();

/**
 * A tőkegörbe térbeli szalagként. Amíg a backtest végpont nem ad riportot,
 * alvó állapotban marad — kitalált tőkegörbe nélkül.
 * @param {{ report: import('../../../domain/models/BacktestReport.js').BacktestReport | null }} props
 */
export default function EquityRibbon3D({ report }) {
  const data = report && report.equity.length > 1 ? report : null;
  return (
    <DataCanvas
      createVisual={createVisual}
      data={data}
      title="Tőkeszalag"
      caption={
        data
          ? 'A szalag gerince a tőke log-skálán. A csúcshoz mért visszaesésben a szalag kiszélesedik, elcsavarodik és vörösbe fordul; a szaggatott szál a benchmark.'
          : 'A backtest-riport elkészülte után itt fut végig a stratégia tőkéje fényszalagként, a visszaeséseknél kiszélesedve.'
      }
      dormantText="NINCS BACKTEST-RIPORT"
      height={320}
    />
  );
}
