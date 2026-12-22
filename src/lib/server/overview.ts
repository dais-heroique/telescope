import type { Client, InValue } from "@libsql/client";
import { buildWhere, type Filters } from "@/lib/filters";
import { hexAt, hexCenter, hexRing } from "@/lib/geo/hex";
import { OV_EXTENT, ovKey } from "./overview-schema";

/**
 * Vue large : mosaïque d'hexagones, regroupements et comptages calculés sur les fichiers « overview » des départements visibles.
 * Coordonnées de travail : « unités monde » = tuile z12 × 4096 (≈ 1,7 m).
 */
export type Rect = { x0: number; y0: number; x1: number; y1: number };
export interface OverviewFiles { main: Client[]; land: Client[] }

const WORLD = 4096 * OV_EXTENT;
export const toWorldX = (lon: number) => ((lon + 180) / 360) * WORLD;
export const toWorldY = (lat: number) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * WORLD;
};
const toLon = (x: number) => (x / WORLD) * 360 - 180;
const toLat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / WORLD))) * 180) / Math.PI;

export function tileRect(z: number, x: number, y: number): Rect {
  const s = WORLD / 2 ** z;
  return { x0: x * s, y0: y * s, x1: (x + 1) * s, y1: (y + 1) * s };
}

/** Plages de clés couvrant un rectangle (une par colonne de tuiles z12). */
function keyRanges(r: Rect, col: string): { sql: string; args: number[] } {
  const parts: string[] = [], args: number[] = [];
  const ty0 = Math.floor(r.y0 / OV_EXTENT), ty1 = Math.floor(r.y1 / OV_EXTENT);
  for (let tx = Math.floor(r.x0 / OV_EXTENT); tx <= Math.floor(r.x1 / OV_EXTENT); tx++) {
    parts.push(`${col} between ? and ?`);
    args.push(ovKey(tx, ty0), ovKey(tx, ty1 + 1) - 1);
  }
  return { sql: `(${parts.join(" or ")})`, args };
}

/** Mêmes plages, plus un cadrage exact : évite de lire des tuiles z12 entières pour une simple marge. */
function inRect(r: Rect, t: string): { sql: string; args: number[] } {
  const kr = keyRanges(r, `${t}.k`);
  return { sql: `${kr.sql} and ((${t}.k >> 32) << 12) + ${t}.px between ? and ? and (((${t}.k >> 20) & 4095) << 12) + ${t}.py between ? and ?`, args: [...kr.args, Math.floor(r.x0), Math.ceil(r.x1), Math.floor(r.y0), Math.ceil(r.y1)] };
}

const position = (k: number, px: number, py: number): [number, number] => {
  const t = Math.floor(k / 2 ** 20);
  return [Math.floor(t / 4096) * OV_EXTENT + px, (t % 4096) * OV_EXTENT + py];
};

/** Un terrain nu (sans bâtiment, vente, DPE ni société) peut-il satisfaire ces filtres ? Sinon son fichier n'est pas téléchargé. */
export function landCanMatch(f: Filters): boolean {
  const ok = new Set(["surfParcelle", "surfLibre", "emprise", "plu", "pm", "copro", "sansVente", "terrainNu"]);
  const active = Object.entries(f).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0));
  if (!active.length || active.some(([k]) => !ok.has(k))) return false;
  return (f.pm === undefined || f.pm === "non") && (f.copro === undefined || f.copro === "non") && !((f.emprise?.[0] ?? 0) > 0);
}

export const hasFilters = (f: Filters) => Object.values(f).some((v) => v !== undefined && !(Array.isArray(v) && v.length === 0));

type Raw = ArrayLike<InValue>;
async function rowsOf(clients: Client[], sql: string, args: InValue[]): Promise<Raw[]> {
  const res = await Promise.all(clients.map((c) => c.execute({ sql, args })));
  return res.flatMap((r) => r.rows as unknown as Raw[]);
}

const median = (a: number[]) => {
  a.sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m]! : (a[m - 1]! + a[m]!) / 2;
};

/** Rayon d'un hexagone à l'écran, en pixels, au zoom entier de la tuile. */
const HEX_PX = 17;

interface Cell { n: number; prix: number[]; s: number; sn: number; dpe: number[]; soc: number; pub: number }

/** Mosaïque : un hexagone par secteur, avec les indicateurs de tous les thèmes (ou le nombre de biens trouvés si des filtres sont actifs). */
export async function mosaic(files: OverviewFiles, z: number, x: number, y: number, filters: Filters): Promise<{ cells: GeoJSON.Feature[]; labels: GeoJSON.Feature[] }> {
  const t = tileRect(z, x, y);
  const R = (HEX_PX * (t.x1 - t.x0)) / 512;
  const m = 2 * R + 1;
  const area = { x0: t.x0 - m, y0: t.y0 - m, x1: t.x1 + m, y1: t.y1 + m };
  const kr = inRect(area, "f");
  const filtered = hasFilters(filters);
  const w = buildWhere(filters);
  const cells = new Map<string, Cell>();
  const add = (r: Raw): Cell | null => {
    const [wx, wy] = position(Number(r[0]), Number(r[1]), Number(r[2]));
    if (wx < area.x0 || wx > area.x1 || wy < area.y0 || wy > area.y1) return null;
    const [q, s] = hexAt(wx, wy, R);
    const id = `${q},${s}`;
    let c = cells.get(id);
    if (!c) cells.set(id, (c = { n: 0, prix: [], s: 0, sn: 0, dpe: [], soc: 0, pub: 0 }));
    c.n++;
    return c;
  };
  if (filtered) {
    const sql = `select f.k, f.px, f.py from parcelles f where ${kr.sql}${w.text}`;
    const args = [...kr.args, ...w.params];
    for (const r of await rowsOf(files.main, sql, args)) add(r);
    if (landCanMatch(filters)) for (const r of await rowsOf(files.land, sql, args)) add(r);
  } else {
    const rows = await rowsOf(files.main, `select f.k, f.px, f.py, f.pm2, f.score, f.dpe, f.is_pm, d.groupe = 'personnes morales non remarquables' from p f left join pmd d on d.id = f.pm where ${kr.sql}`, kr.args);
    for (const r of rows) {
      const c = add(r);
      if (!c) continue;
      if (r[3] !== null) c.prix.push(Number(r[3]));
      if (r[4] !== null) { c.s += Number(r[4]); c.sn++; }
      if (r[5]) c.dpe.push("ABCDEFG".indexOf(String(r[5])) + 1);
      if (Number(r[6])) { if (Number(r[7])) c.soc++; else c.pub++; }
    }
  }
  const out: GeoJSON.Feature[] = [], labels: GeoJSON.Feature[] = [];
  for (const [id, c] of cells) {
    const [q, s] = id.split(",").map(Number) as [number, number];
    const [cx, cy] = hexCenter(q, s, R);
    if (cx < t.x0 - R || cx > t.x1 + R || cy < t.y0 - R || cy > t.y1 + R) continue;
    const properties: Record<string, number> = { n: c.n };
    if (!filtered) {
      if (c.prix.length >= 3) properties.p = Math.round(median(c.prix));
      if (c.sn >= 5) properties.s = Math.round((10 * c.s) / c.sn) / 10;
      if (c.dpe.length >= 3) { properties.d = Math.round(median(c.dpe)); properties.fg = Math.round((100 * c.dpe.filter((v) => v >= 6).length) / c.dpe.length); }
      properties.soc = Math.round((100 * c.soc) / c.n);
      properties.pub = Math.round((100 * c.pub) / c.n);
    }
    out.push({ type: "Feature", properties, geometry: { type: "Polygon", coordinates: [hexRing(cx, cy, R).map(([a, b]) => [toLon(a), toLat(b)])] } });
    if (cx >= t.x0 && cx < t.x1 && cy >= t.y0 && cy < t.y1) labels.push({ type: "Feature", properties, geometry: { type: "Point", coordinates: [toLon(cx), toLat(cy)] } });
  }
  return { cells: out, labels };
}

const GROUP_PX = 38;

/** Ventes, permis ou copropriétés regroupés : un rond numéroté par secteur au lieu de centaines de points. */
export async function groups(files: OverviewFiles, table: "ventes" | "permis" | "copros", z: number, x: number, y: number, filters: Filters): Promise<GeoJSON.Feature[]> {
  const t = tileRect(z, x, y);
  const R = (GROUP_PX * (t.x1 - t.x0)) / 512;
  const area = { x0: t.x0 - 2 * R, y0: t.y0 - 2 * R, x1: t.x1 + 2 * R, y1: t.y1 + 2 * R };
  const kr = inRect(area, "v");
  const w = buildWhere(filters);
  const cond = hasFilters(filters) ? ` and exists (select 1 from parcelles f where f.k = v.pk${w.text})` : "";
  const recent = table === "permis" ? " and v.d >= date('now', '-5 years')" : "";
  const cells = new Map<string, { n: number; x: number; y: number }>();
  for (const r of await rowsOf(files.main, `select v.k, v.px, v.py from ${table} v where ${kr.sql}${recent}${cond}`, [...kr.args, ...(cond ? w.params : [])])) {
    const [wx, wy] = position(Number(r[0]), Number(r[1]), Number(r[2]));
    const [q, s] = hexAt(wx, wy, R);
    const id = `${q},${s}`;
    const c = cells.get(id) ?? { n: 0, x: 0, y: 0 };
    c.n++; c.x += wx; c.y += wy;
    cells.set(id, c);
  }
  const out: GeoJSON.Feature[] = [];
  for (const [id, c] of cells) {
    const [q, s] = id.split(",").map(Number) as [number, number];
    // le groupe appartient à la tuile qui contient le centre de sa case : dessiné une seule fois, et complet
    const [hx, hy] = hexCenter(q, s, R);
    if (hx < t.x0 || hx >= t.x1 || hy < t.y0 || hy >= t.y1) continue;
    out.push({ type: "Feature", properties: { nb: c.n }, geometry: { type: "Point", coordinates: [toLon(c.x / c.n), toLat(c.y / c.n)] } });
  }
  return out;
}

/** Nombre de biens correspondant aux filtres dans une emprise. */
export async function countIn(files: OverviewFiles, bbox: [number, number, number, number], filters: Filters): Promise<number> {
  const r: Rect = { x0: toWorldX(bbox[0]), x1: toWorldX(bbox[2]), y0: toWorldY(bbox[3]), y1: toWorldY(bbox[1]) };
  const kr = inRect(r, "f");
  const w = buildWhere(filters);
  const sql = `select count(*) from parcelles f where ${kr.sql}${w.text}`;
  const args = [...kr.args, ...w.params];
  const res = await Promise.all([rowsOf(files.main, sql, args), landCanMatch(filters) ? rowsOf(files.land, sql, args) : Promise.resolve([])]);
  return res.flat().reduce((a, x) => a + Number(x[0]), 0);
}
