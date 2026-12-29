import type { Pt, Terrain } from "./types";

/** Géométrie du terrain en mètres et implantation de bâtiments sur une grille. Fonctions pures. */
const K_LAT = 110574;
export const versLocal = (o: Pt) => {
  const k = 111320 * Math.cos((o[1] * Math.PI) / 180);
  return (p: number[]): Pt => [Math.round((p[0]! - o[0]) * k * 100) / 100, Math.round((p[1]! - o[1]) * K_LAT * 100) / 100];
};
export const polygonesDe = (g: GeoJSON.Geometry, f: (p: number[]) => Pt): Pt[][][] =>
  (g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []).map((p) => p.map((r) => r.map(f)));

export const aire = (r: Pt[]) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
export const airePolygones = (ps: Pt[][][]) => ps.reduce((s, p) => s + aire(p[0]!) - p.slice(1).reduce((t, r) => t + aire(r), 0), 0);

const dansAnneau = (p: Pt, r: Pt[]) => {
  let d = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i]!, b = r[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) d = !d;
  }
  return d;
};
export const dans = (p: Pt, polygones: Pt[][][]) => polygones.some((g) => dansAnneau(p, g[0]!) && !g.slice(1).some((t) => dansAnneau(p, t)));

export const distanceSegment = (p: Pt, a: Pt, b: Pt) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
export const emprise = (pts: Pt[]) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))] as [number, number, number, number];

type Forme = { idu: string; polygones: Pt[][][] };

/** Côtés extérieurs du terrain : on regarde juste de l'autre côté de chaque côté s'il y a une parcelle (voisin) ou rien (rue, espace public). */
export function limitesDe(parcelles: Forme[], voisines: Forme[]): Terrain["limites"] {
  const terrain = parcelles.flatMap((p) => p.polygones), autour = voisines.flatMap((p) => p.polygones);
  const out: Terrain["limites"] = [];
  for (const anneau of terrain.flat())
    for (let i = 0; i < anneau.length - 1; i++) {
      const a = anneau[i]!, b = anneau[i + 1]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 0.05) continue;
      const n: Pt = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      // un long côté peut longer un voisin puis la rue : on le coupe en morceaux
      const k = Math.max(1, Math.min(40, Math.round(l / 4)));
      let cours: { a: Pt; b: Pt; voie: boolean } | null = null;
      for (let j = 0; j < k; j++) {
        const at = (t: number, d = 0): Pt => [a[0] + (b[0] - a[0]) * t + n[0] * d, a[1] + (b[1] - a[1]) * t + n[1] * d];
        const m = (j + 0.5) / k;
        const dehors = [at(m, 0.4), at(m, -0.4)].find((p) => !dans(p, terrain));
        if (!dehors) { cours = null; continue; } // limite entre deux parcelles réunies
        const s = dehors[0] === at(m, 0.4)[0] && dehors[1] === at(m, 0.4)[1] ? 1 : -1;
        const voie = !dans(at(m, 1.2 * s), autour);
        if (cours && cours.voie === voie) cours.b = at((j + 1) / k);
        else out.push((cours = { a: at(j / k), b: at((j + 1) / k), voie }));
      }
    }
  return out;
}

export interface Rect { contour: Pt[]; surface: number; l: number; h: number }

/** Direction principale : le plus long côté sur rue, sinon le plus long côté. */
export function axeDe(limites: Terrain["limites"]): number {
  const total = new Map<number, number>();
  const rues = limites.some((l) => l.voie);
  for (const l of limites) {
    const d = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
    // à 2° près, modulo 90°
    const k = (((Math.round((Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) * 90) / Math.PI) % 45) + 45) % 45);
    total.set(k, (total.get(k) ?? 0) + d * (rues && !l.voie ? 0.5 : 1));
  }
  const best = [...total].sort((a, b) => b[1] - a[1])[0];
  return best ? (best[0] * Math.PI) / 90 : 0;
}

/** Implante des rectangles alignés sur la direction principale, là où `permis` est vrai ; à taille égale, là où `eloignement` est le plus petit. */
export class Implantation {
  private readonly cos: number; private readonly sin: number;
  private readonly x0: number; private readonly y0: number;
  readonly pas: number; private readonly cols: number; private readonly rows: number;
  private readonly libre: Uint8Array;
  private readonly loin: Float32Array | null;

  constructor(terrain: Terrain, axe: number, permis: (p: Pt) => boolean, eloignement?: (p: Pt) => number) {
    this.cos = Math.cos(axe); this.sin = Math.sin(axe);
    const pts = terrain.parcelles.flatMap((p) => p.polygones.flatMap((g) => g[0]!)).map((p) => this.tourner(p));
    const [x0, y0, x1, y1] = emprise(pts);
    this.x0 = x0; this.y0 = y0;
    this.pas = Math.max(0.5, Math.min(1, Math.sqrt(((x1 - x0) * (y1 - y0)) / 50_000)), Math.sqrt(((x1 - x0) * (y1 - y0)) / 400_000));
    this.cols = Math.ceil((x1 - x0) / this.pas); this.rows = Math.ceil((y1 - y0) / this.pas);
    this.libre = new Uint8Array(this.cols * this.rows);
    this.loin = eloignement ? new Float32Array(this.cols * this.rows) : null;
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const p = this.monde(x0 + (c + 0.5) * this.pas, y0 + (r + 0.5) * this.pas), i = r * this.cols + c;
      this.libre[i] = permis(p) ? 1 : 0;
      if (this.loin && this.libre[i]) this.loin[i] = eloignement!(p);
    }
  }
  private tourner(p: Pt): Pt { return [p[0] * this.cos + p[1] * this.sin, -p[0] * this.sin + p[1] * this.cos]; }
  private monde(x: number, y: number): Pt { return [x * this.cos - y * this.sin, x * this.sin + y * this.cos]; }

  /** Surface libre restante, en m². */
  get surface() { return this.libre.reduce((s, v) => s + v, 0) * this.pas ** 2; }

  /**
   * Pose le plus grand rectangle possible : l'un des côtés vaut une des `profondeurs` (essayées de la plus grande à la plus petite), l'autre est
   * compris entre `lMin` et `lMax` et la surface ne dépasse pas `max`. L'espace autour (`ecart`) est ensuite réservé.
   */
  poser(o: { profondeurs: number[]; lMin: number; lMax: number; max: number; ecart: number }): Rect | null {
    let best: { c: number; r: number; w: number; h: number; s: number; e: number } | null = null;
    const { cols, rows, pas, libre, loin } = this;
    for (const droit of [true, false]) {
      const W = droit ? cols : rows, H = droit ? rows : cols;
      const v = (c: number, r: number) => (droit ? libre[r * cols + c] : libre[c * cols + r]);
      const haut = new Uint16Array(W);
      const ps = o.profondeurs.map((p) => ({ n: Math.max(1, Math.round(p / pas)), lMin: Math.max(1, Math.floor(o.lMin / pas)), lMax: Math.floor(Math.min(o.lMax, o.max / p) / pas) })).filter((p) => p.lMax >= p.lMin);
      for (let r = 0; r < H; r++) {
        for (let c = 0; c < W; c++) haut[c] = v(c, r) ? haut[c]! + 1 : 0;
        for (const p of ps) {
          let debut = 0;
          for (let c = 0; c <= W; c++) {
            if (c < W && haut[c]! >= p.n) continue;
            const l = Math.min(c - debut, p.lMax);
            const s = l * p.n;
            if (l >= p.lMin && (!best || s > best.s * (loin ? 0.999 : 1.001))) {
              const b = droit ? { c: debut, r: r - p.n + 1, w: l, h: p.n } : { c: r - p.n + 1, r: debut, w: p.n, h: l };
              const e = loin ? loin[(b.r + (b.h >> 1)) * cols + b.c + (b.w >> 1)]! : 0;
              if (!best || s > best.s * 1.001 || e < best.e - 0.01) best = { ...b, s, e };
            }
            debut = c + 1;
          }
        }
      }
    }
    if (!best) return null;
    const e = Math.ceil(o.ecart / pas);
    for (let r = Math.max(0, best.r - e); r < Math.min(rows, best.r + best.h + e); r++) for (let c = Math.max(0, best.c - e); c < Math.min(cols, best.c + best.w + e); c++) libre[r * cols + c] = 0;
    const [ax, ay, bx, by] = [this.x0 + best.c * pas, this.y0 + best.r * pas, this.x0 + (best.c + best.w) * pas, this.y0 + (best.r + best.h) * pas];
    return { contour: [this.monde(ax, ay), this.monde(bx, ay), this.monde(bx, by), this.monde(ax, by)], surface: best.w * best.h * pas ** 2, l: Math.max(best.w, best.h) * pas, h: Math.min(best.w, best.h) * pas };
  }
}
