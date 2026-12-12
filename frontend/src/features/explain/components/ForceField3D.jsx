import { useMemo } from 'react';
import DataCanvas from '../../../shared/components/DataCanvas.jsx';
import { ForceFieldVisual } from '../../../shared/scene/visuals/ForceFieldVisual.js';

const createVisual = () => new ForceFieldVisual();

/**
 * A becslést mozgató tényezők erőtere. Csak élő magyarázatból épül; amíg a
 * magyarázó végpont nem ad adatot, alvó állapotban marad (kitalált tényezők nélkül).
 * @param {{ explanation: { drivers: object[] } | null }} props
 */
export default function ForceField3D({ explanation }) {
  const data = useMemo(() => (explanation?.drivers?.length ? { drivers: explanation.drivers } : null), [explanation]);
  return (
    <DataCanvas
      createVisual={createVisual}
      data={data}
      title="Erőtér"
      caption={
        data
          ? 'Minden sugár egy jellemzőcsoport: hossza és sűrűsége a részesedése. Felülről, melegen: növeli; alulról, hidegen: csökkenti a várható ingadozást.'
          : 'Az élő magyarázat (mely tényezők mozgatják a mai becslést) a magyarázó végpont elkészülte után rajzolódik ki itt.'
      }
      dormantText="NINCS ÉLŐ MAGYARÁZAT"
      height={240}
    />
  );
}
