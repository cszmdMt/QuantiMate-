/**
 * Az alkalmazás közös SVG-szűrői (egyszer, láthatatlanul a DOM-ban).
 *
 * `qm-liquid`: „folyékony üveg” — lassú, nagy léptékű turbulencia torzítja a
 * panel mögötti képet, mintha vastag, egyenetlen üvegen át látszana. Csak a
 * Chromium-alapú böngészők alkalmazzák `backdrop-filter`-ben; máshol a sima
 * elmosás marad (lásd GlassSurfaces.css).
 */
export default function GlassFilters() {
  return (
    <svg className="qm-glass-filters" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter id="qm-liquid" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.006 0.011" numOctaves="2" seed="11" result="noise" />
          <feGaussianBlur in="noise" stdDeviation="2" result="softNoise" />
          <feDisplacementMap in="SourceGraphic" in2="softNoise" scale="26" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}
