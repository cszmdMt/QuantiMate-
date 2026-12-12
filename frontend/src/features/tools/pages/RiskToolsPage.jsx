import { useState } from 'react';
import { useTicker } from '../../../app/providers/TickerProvider.jsx';
import PageHeader from '../../../shared/components/PageHeader.jsx';
import PositionSizer from '../components/PositionSizer.jsx';
import RiskInputsPanel from '../components/RiskInputsPanel.jsx';
import StopLossHelper from '../components/StopLossHelper.jsx';
import { useRiskInputs } from '../hooks/useRiskInputs.js';
import './RiskToolsPage.css';

/** Kockázati eszközök: pozícióméret és stop-loss segéd egy helyen. */
export default function RiskToolsPage() {
  const { ticker } = useTicker();
  const inputs = useRiskInputs(ticker);
  // a kiválasztott stop-szint is a tickerhez kötött — másik részvényre nem visszük át
  const [stopEntry, setStopEntry] = useState({ ticker, value: null });
  const stopPrice = stopEntry.ticker === ticker ? stopEntry.value : null;
  const setStopPrice = (value) => setStopEntry({ ticker, value });

  return (
    <div className="qm-tools">
      <PageHeader
        eyebrow="RISK TOOLS · POSITION SIZING · STOP-LOSS"
        title="Kockázati eszközök"
        description="Nem azt mondjuk meg, mit vegyél — hanem hogy egy ügylet mekkora kockázattal jár, és hogyan tartsd kordában."
      />
      <div className="qm-tools__grid">
        <RiskInputsPanel inputs={inputs} />
        <PositionSizer inputs={inputs} stopPrice={stopPrice} onClearStop={() => setStopPrice(null)} />
        <StopLossHelper inputs={inputs} selectedStop={stopPrice} onSelectStop={setStopPrice} />
      </div>
    </div>
  );
}
