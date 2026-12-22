/** Simplification Douglas-Peucker (en degrés, longitude corrigée de la latitude). Les anneaux réduits à moins de 4 points sont retirés. */
function dp(pts: number[][], tol: number): number[][] {
  const n = pts.length;
  if (n <= 4) return pts;
  const kx = Math.cos((pts[0]![1]! * Math.PI) / 180);
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  // anneau fermé : premier = dernier, on coupe au point le plus éloigné
  let far = 0, fd = -1;
  for (let i = 1; i < n - 1; i++) {
    const d = ((pts[i]![0]! - pts[0]![0]!) * kx) ** 2 + (pts[i]![1]! - pts[0]![1]!) ** 2;
    if (d > fd) { fd = d; far = i; }
  }
  keep[far] = 1;
  const stack: [number, number][] = [[0, far], [far, n - 1]];
  const t2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = pts[a]![0]! * kx, ay = pts[a]![1]!, bx = pts[b]![0]! * kx, by = pts[b]![1]!;
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    let m = -1, md = t2;
    for (let i = a + 1; i < b; i++) {
      const x = pts[i]![0]! * kx, y = pts[i]![1]!;
      const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
      const d = (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2;
      if (d > md) { md = d; m = i; }
    }
    if (m > 0) { keep[m] = 1; stack.push([a, m], [m, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

export function simplifyGeom(g: GeoJSON.MultiPolygon, tol: number): GeoJSON.MultiPolygon {
  const coordinates: number[][][][] = [];
  for (const poly of g.coordinates) {
    const rings = poly.map((r) => dp(r, tol)).filter((r) => r.length >= 4);
    // l'anneau extérieur a disparu : tout le polygone est plus petit que la tolérance
    if (poly[0] && dp(poly[0], tol).length >= 4) coordinates.push(rings);
  }
  return { type: "MultiPolygon", coordinates };
}
