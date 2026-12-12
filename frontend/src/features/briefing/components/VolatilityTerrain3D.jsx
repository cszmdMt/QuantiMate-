import DataCanvas from '../../../shared/components/DataCanvas.jsx';
import { VolatilityTerrainVisual } from '../../../shared/scene/visuals/VolatilityTerrainVisual.js';
import { useVolatilitySurface } from '../../ledger/hooks/useVolatilitySurface.js';

const createVisual = () => new VolatilityTerrainVisual();

/**
 * A kockázati „domborzat”: az elmúlt napok előrejelzett ingadozása horizontonként.
 * Ha a felület nem érhető el vagy üres, az alvó (lapos rács) változat látszik.
 */
export default function VolatilityTerrain3D({ ticker }) {
  const surface = useVolatilitySurface(ticker);
  const data = surface.status === 'success' && !surface.data.isEmpty ? surface.data : null;
  const regimeNote = data
    ? data.hasRegimes
      ? 'Az elülső sáv a rögzített piaci rezsimet mutatja.'
      : 'Rezsim-adat még nincs rögzítve ezekre a napokra, ezért rezsim-sáv nem jelenik meg.'
    : '';
  return (
    <DataCanvas
      createVisual={createVisual}
      data={data}
      title="Kockázati domborzat"
      caption={`Balról jobbra az idő, hátrafelé a horizont (1 → 5 → 21 nap). A magasság és a szín a napi egyenértékű előrejelzett ingadozás (σ/√h) az ablak legkisebb és legnagyobb értéke között: minél magasabb, annál szélesebb sávra számít a modell. A fénylő gerincek a rögzített horizontok, köztük simított. ${regimeNote}`}
      dormantText="NINCS ELŐREJELZÉSI ELŐZMÉNY"
      height={340}
    />
  );
}
