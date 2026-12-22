/** Grille d'hexagones (pointe en haut) en unités « monde » : la même partout, donc sans raccord visible entre deux tuiles. */
const S3 = Math.sqrt(3);

export function hexAt(x: number, y: number, r: number): [q: number, s: number] {
  const fq = ((S3 / 3) * x - y / 3) / r, fr = ((2 / 3) * y) / r, fs = -fq - fr;
  let q = Math.round(fq), rr = Math.round(fr);
  const s = Math.round(fs);
  const dq = Math.abs(q - fq), dr = Math.abs(rr - fr), ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -rr - s;
  else if (dr > ds) rr = -q - s;
  return [q, rr];
}

export const hexCenter = (q: number, r: number, R: number): [number, number] => [R * S3 * (q + r / 2), R * 1.5 * r];

/** Sommets (anneau fermé) ; `k` < 1 laisse un léger jour entre voisins. */
export function hexRing(cx: number, cy: number, R: number, k = 0.94): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= 6; i++) {
    const a = (Math.PI / 180) * (60 * (i % 6) - 30);
    out.push([cx + R * k * Math.cos(a), cy + R * k * Math.sin(a)]);
  }
  return out;
}
