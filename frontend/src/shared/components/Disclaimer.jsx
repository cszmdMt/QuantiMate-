import './Disclaimer.css';

/** Állandó figyelmeztetés: a felület becslést ad, nem befektetési tanácsot. */
export default function Disclaimer({ compact = false }) {
  return (
    <p className={`qm-disclaimer${compact ? ' qm-disclaimer--compact' : ''}`} role="note">
      <strong>Nem befektetési tanácsadás.</strong> A QuantiMate statisztikai becsléseket és kockázati kereteket mutat; a
      döntés és annak felelőssége a tiéd. A múltbeli eredmények nem garantálják a jövőbelieket.
    </p>
  );
}
