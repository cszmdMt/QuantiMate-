import { useMemo } from 'react';
import DataCanvas from '../../../shared/components/DataCanvas.jsx';
import { ProbabilityTunnelVisual } from '../../../shared/scene/visuals/ProbabilityTunnelVisual.js';

const createVisual = () => new ProbabilityTunnelVisual();

/**
 * Az előrejelzés „védjegy-látványa”: a valószínűségi alagút. A múltbeli rész a
 * napló valós 1 napos sávjaiból és a realizált árakból áll (ha a napló elérhető);
 * a jövő a legfrissebb 1/5/21 napos előrejelzés.
 * @param {{ forecast: object|null, ledger: object|null }} props
 */
export default function ProbabilityTunnel3D({ forecast, ledger }) {
  const data = useMemo(
    () => (forecast ? { forecast, history: ledger?.entries ?? [] } : null),
    [forecast, ledger],
  );
  return (
    <DataCanvas
      createVisual={createVisual}
      data={data}
      title="Valószínűségi alagút"
      caption="A külső cső a 90 %-os, a belső az 50 %-os sáv: átmérője a sáv szélessége. A fénygyűrűk az ismert horizontok (1, 5, 21 nap), köztük interpolált. Mögötte a napló korábbi napi sávjai és a valós záróárak szála (zöld: a sávban, piros: kívül)."
      dormantText="NINCS ELŐREJELZÉS"
      height={380}
    />
  );
}
