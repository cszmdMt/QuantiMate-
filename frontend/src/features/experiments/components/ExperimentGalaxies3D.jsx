import { useMemo } from 'react';
import DataCanvas from '../../../shared/components/DataCanvas.jsx';
import { ExperimentGalaxyVisual } from '../../../shared/scene/visuals/ExperimentGalaxyVisual.js';

const createVisual = () => new ExperimentGalaxyVisual();

/**
 * A kísérlet dátumpárjai galaxisokként: sávonként egy spirál, verziónként egy kar.
 * @param {{ comparison: import('../../../domain/models/ExperimentRun.js').ExperimentComparison }} props
 */
export default function ExperimentGalaxies3D({ comparison }) {
  const data = useMemo(
    () => (comparison?.bands?.length ? { bands: comparison.bands, versions: comparison.run.versions } : null),
    [comparison],
  );
  return (
    <DataCanvas
      createVisual={createVisual}
      data={data}
      title="Kísérleti galaxisok"
      caption="Sávonként egy galaxis, verziónként egy spirálkar. Minden csillag egy dátumpár: a középponttól mért távolsága a veszteség relatív eltérése a referenciától. A világos gyűrűn belüli csillag verte a referenciát. Ahol az eltérések aprók, a sugárirány sávonként nyújtott (a felirat jelzi). A forgás csak díszítés."
      dormantText="NINCS KÍSÉRLETI ADAT"
      height={360}
    />
  );
}
