import { useMemo } from 'react';
import DataCanvas from '../../../shared/components/DataCanvas.jsx';
import { HashChainVisual } from '../../../shared/scene/visuals/HashChainVisual.js';

const createVisual = () => new HashChainVisual();

/**
 * A napló hash-lánca 3D-ben (a megmutatott, legutóbbi bejegyzések). Adat nélkül
 * a lánc „alvó” szelleme látszik — blokk-adatok, hash-ek nélkül.
 * @param {{ ledger: import('../../../domain/models/LedgerChain.js').LedgerChain | null }} props
 */
export default function HashChain3D({ ledger }) {
  const data = useMemo(
    () => (ledger && ledger.entries.length > 0 ? { entries: ledger.entries, brokenIndex: ledger.brokenEntryIndex } : null),
    [ledger],
  );
  const caption = ledger
    ? ledger.isIntact
      ? `Ellenőrző impulzus fut végig a ${ledger.entries.length} legutóbbi blokkon: a lánc ép. Kék = élő, lila = pótolt, szürke = visszamenőleges rögzítés; a blokk fölötti fény zöld, ha az ár a 90 %-os sávban zárt.`
      : 'A lánc megszakadt: az ellenőrző impulzus pirosan megáll ott, ahol a hash-lánc először sérül.'
    : 'A napi feladat első futása után itt épül fel a napló hash-lánca, blokkról blokkra.';

  return (
    <DataCanvas
      createVisual={createVisual}
      data={data}
      title="Hash-lánc · SHA-256"
      caption={caption}
      dormantText="A LÁNC MÉG ÜRES"
      height={300}
    />
  );
}
