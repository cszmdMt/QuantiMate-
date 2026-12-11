/**
 * Drótváz-előnézet a még üres oldalakhoz: a jövőbeli blokkok helye és neve,
 * értékek nélkül. `rows`: [[{ label, tall? }, …], …]
 */
export default function SkeletonPreview({ rows }) {
  return (
    <div className="qm-skeleton" aria-hidden="true">
      {rows.map((row, rowIndex) => (
        <div key={rowIndex} className="qm-skeleton__row">
          {row.map((block) => (
            <div key={block.label} className={`qm-skeleton__block${block.tall ? ' qm-skeleton__block--tall' : ''}`}>
              {block.label}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
