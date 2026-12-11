/**
 * Törött vonallal közelített pálya, amelyen a szinaptikus impulzusok
 * ívhossz szerint haladnak. A színe a két vége között lineárisan változik.
 */
export class SignalPath {
  /**
   * @param {Float32Array} points xyz hármasok
   * @param {{ clusterIndex: number, kind: 'tendril'|'local'|'bridge', startColor: THREE.Color, endColor: THREE.Color }} meta
   */
  constructor(points, { clusterIndex, kind, startColor, endColor }) {
    this.points = points;
    this.clusterIndex = clusterIndex;
    this.kind = kind;
    this.startColor = startColor;
    this.endColor = endColor;

    const count = points.length / 3;
    this.cumulative = new Float32Array(count);
    let total = 0;
    for (let i = 1; i < count; i += 1) {
      const dx = points[i * 3] - points[(i - 1) * 3];
      const dy = points[i * 3 + 1] - points[(i - 1) * 3 + 1];
      const dz = points[i * 3 + 2] - points[(i - 1) * 3 + 2];
      total += Math.sqrt(dx * dx + dy * dy + dz * dz);
      this.cumulative[i] = total;
    }
    this.length = Math.max(total, 1e-4);
  }

  /** A pálya `distance` ívhosszú pontját írja az `out` tömbbe (offset-től). */
  sampleInto(distance, out, offset) {
    const d = distance <= 0 ? 0 : distance >= this.length ? this.length : distance;
    const cumulative = this.cumulative;
    let segment = 1;
    while (segment < cumulative.length - 1 && cumulative[segment] < d) segment += 1;
    const segStart = cumulative[segment - 1];
    const segLength = cumulative[segment] - segStart || 1;
    const t = (d - segStart) / segLength;
    const a = (segment - 1) * 3;
    const b = segment * 3;
    const p = this.points;
    out[offset] = p[a] + (p[b] - p[a]) * t;
    out[offset + 1] = p[a + 1] + (p[b + 1] - p[a + 1]) * t;
    out[offset + 2] = p[a + 2] + (p[b + 2] - p[a + 2]) * t;
  }
}
