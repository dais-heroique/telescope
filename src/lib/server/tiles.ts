import geojsonvtModule from "geojson-vt";
import { fromGeojsonVt } from "vt-pbf";
import { buildWhere, type Filters } from "@/lib/filters";
import { decodeGeom } from "@/lib/geo/codec";
import { pointTileRange, tileIndexSql } from "@/lib/geo/tile-index";
import { LEVELS, POINT_LEVEL } from "./data-schema";
import { query } from "./db";
import { groups, hasFilters, mosaic, type OverviewFiles } from "./overview";
import { enedisFeatures, isRemoteLayer } from "./reseau";

export const TILE_LAYERS = ["parcelles", "bati", "dvf", "plu", "permis", "copros", "mosaique", "hta-aerien", "hta-souterrain", "bt-aerien", "bt-souterrain", "postes-htabt"] as const;
export type TileLayer = (typeof TILE_LAYERS)[number];

/** La vue large (mosaïque, zones PLU simplifiées, regroupements) commence ici : l'échelle « 1 km » correspond aux zooms 11 à 12. */
export const WIDE_MIN = 10;
/** Mosaïque jusqu'à ce zoom ; au-delà, les parcelles elles-mêmes. */
export const MOSAIC_MAX = 12;
/** Ventes, permis, copropriétés : regroupés jusqu'à ce zoom, un par un au-delà. */
export const GROUP_MAX = 14;

/** Zoom minimal servi par couche (au-dessous : tuile vide, pour protéger la base). */
export const MIN_ZOOM: Record<TileLayer, number> = {
  parcelles: 13, bati: 15, dvf: WIDE_MIN, plu: WIDE_MIN, permis: WIDE_MIN, copros: WIDE_MIN, mosaique: WIDE_MIN,
  // réseau électrique Enedis (lu à la demande, tuiles denses)
  "hta-aerien": 12, "hta-souterrain": 12, "bt-aerien": 15, "bt-souterrain": 15, "postes-htabt": 13,
};

/** Couches lues sur des API externes (aucune donnée importée nécessaire). */
export const isExternalLayer = (l: string) => isRemoteLayer(l);

// geojson-vt v4 : export par défaut = classe (les typings embarqués ne la déclarent pas comme constructible).
const GeoJSONVT = geojsonvtModule as unknown as new (data: GeoJSON.FeatureCollection, options: Record<string, number>) => { getTile(z: number, x: number, y: number): unknown };

type Props = Record<string, string | number | null>;
type Blob = ArrayBuffer | Uint8Array;

const feat = (geometry: GeoJSON.Geometry, properties: Props): GeoJSON.Feature => ({ type: "Feature", geometry, properties });
const point = (lon: number, lat: number, properties: Props) => feat({ type: "Point", coordinates: [lon, lat] }, properties);

/**
 * Condition SQL « lié à au moins une parcelle qui satisfait les filtres » pour les couches de points (ventes, permis, copropriétés).
 * Sans filtre actif : aucune restriction. `link` = table de liaison vers les parcelles, `key` = clé de l'objet.
 */
function linked(filters: Filters, link: string, key: string): { text: string; params: (string | number)[] } {
  if (Object.keys(filters).length === 0) return { text: "", params: [] };
  const w = buildWhere(filters);
  return { text: ` and ${key} in (select l.${key} from ${link} l join parcelles f on f.idu = l.idu where 1 = 1${w.text})`, params: [...w.params] };
}

/** Lignes SQL d'une couche → FeatureCollection GeoJSON. */
async function layerFeatures(layer: TileLayer, z: number, x: number, y: number, filters: Filters): Promise<GeoJSON.Feature[]> {
  if (isRemoteLayer(layer)) return enedisFeatures(layer, z, x, y);
  switch (layer) {
    case "parcelles": {
      const idx = tileIndexSql("idx_parcelles", z, x, y, [...LEVELS.parcelles], { table: "parcelles", idCol: "idu", xCol: "t16x", yCol: "t16y" });
      const w = buildWhere(filters);
      const rows = await query<Props & { geom: Blob }>(
        `select f.idu, f.contenance as c, f.dpe_latest as dpe, f.score as s, f.last_sale_prix_m2 as pm2,
                case when f.is_pm = 1 then case when f.pm_groupe = 'personnes morales non remarquables' then 1 else 2 end end as pm, f.geom
         from parcelles f where f.idu in (${idx.sql}) ${hasFilters(filters) ? "" : `and (f.nb_batiments > 0 or f.score is not null or f.is_pm = 1 or f.last_sale_date is not null or f.dpe_latest is not null)${z >= 15 ? "" : " and coalesce(f.contenance, 0) >= 150"}`}${w.text}`,
        [...idx.args, ...w.params],
      );
      return rows.map(({ geom, ...p }) => feat(decodeGeom(geom), p));
    }
    case "bati": {
      const idx = tileIndexSql("idx_batiments", z, x, y, [...LEVELS.batiments], { table: "batiments", idCol: "bg_id", xCol: "t16x", yCol: "t16y" });
      const rows = await query<Props & { geom: Blob }>(
        `select b.bg_id as id, b.annee_construction as an, b.nb_log as nl, b.hauteur_max as h, b.usage_principal as u, b.surface_sol as s,
                (b.rnic_numero is not null) as cp, b.geom from batiments b where b.bg_id in (${idx.sql})`,
        idx.args,
      );
      return rows.map(({ geom, ...p }) => feat(decodeGeom(geom), p));
    }
    case "plu": {
      const idx = tileIndexSql("idx_plu_zones", z, x, y, [...LEVELS.plu_zones]);
      // group by gid : une zone à cheval sur deux morceaux est stockée dans chacun, sans quoi elle serait dessinée deux fois (teinte plus foncée)
      const rows = await query<Props & { geom: Blob }>(
        `select p.gid as id, p.typezone as t, p.libelle as l, substr(p.libelong, 1, 160) as lg, p.geom from plu_zones p where p.gid in (${idx.sql}) group by p.gid`,
        idx.args,
      );
      return rows.map(({ geom, ...p }) => feat(decodeGeom(geom), p));
    }
    case "dvf": {
      const r = pointTileRange(z, x, y, POINT_LEVEL);
      // Filtres actifs : seules les ventes portant sur des parcelles qui satisfont les filtres restent affichées
      const w = linked(filters, "dvf_mutation_parcelles", "id_mutation");
      const rows = await query<Props & { lon: number; lat: number }>(
        `select id_mutation as id, date_mutation as d, prix_m2 as p, valeur_fonciere as v, type_principal as t, lon, lat from dvf_mutations
         where tx between ? and ? and ty between ? and ? and valeur_fonciere > 0 ${z >= 14 ? "" : "and prix_m2 is not null"}${w.text}`,
        [r.x0, r.x1, r.y0, r.y1, ...w.params],
      );
      return rows.map(({ lon, lat, ...p }) => point(lon, lat, p));
    }
    case "permis": {
      const r = pointTileRange(z, x, y, POINT_LEVEL);
      const w = linked(filters, "permis_parcelles", "num_dau");
      const rows = await query<Props & { lon: number; lat: number }>(
        `select num_dau as id, type_dau as t, kind as k, date_autorisation as d, nb_logements as nl, lon, lat from permis
         where tx between ? and ? and ty between ? and ? and date_autorisation >= date('now', '-5 years') and lon is not null${w.text}`,
        [r.x0, r.x1, r.y0, r.y1, ...w.params],
      );
      return rows.map(({ lon, lat, ...p }) => point(lon, lat, p));
    }
    case "copros": {
      const r = pointTileRange(z, x, y, POINT_LEVEL);
      const w = linked(filters, "rnic_parcelles", "numero");
      const rows = await query<Props & { lon: number; lat: number }>(
        `select numero as id, nom as n, nb_lots as lots, periode_construction as per, lon, lat from rnic_copros where tx between ? and ? and ty between ? and ? and lon is not null${w.text}`,
        [r.x0, r.x1, r.y0, r.y1, ...w.params],
      );
      return rows.map(({ lon, lat, ...p }) => point(lon, lat, p));
    }
    case "mosaique":
      return []; // vue large seulement (voir renderWideTile)
  }
}

type VtTile = ReturnType<InstanceType<typeof GeoJSONVT>["getTile"]>;

function cut(features: GeoJSON.Feature[], z: number, x: number, y: number): VtTile | null {
  if (!features.length) return null;
  const index = new GeoJSONVT({ type: "FeatureCollection", features }, { maxZoom: z, indexMaxZoom: 0, indexMaxPoints: 0, tolerance: 3, extent: 4096, buffer: 64 });
  return index.getTile(z, x, y) || null;
}

function encode(layers: Record<string, VtTile | null>): Uint8Array | null {
  const full = Object.fromEntries(Object.entries(layers).filter(([, t]) => t));
  return Object.keys(full).length ? fromGeojsonVt(full as never, { version: 2, extent: 4096 }) : null;
}

/** Cette tuile se lit-elle dans les fichiers de vue large ? */
export function isWide(layer: TileLayer, z: number): boolean {
  if (layer === "mosaique" || layer === "plu") return z <= MOSAIC_MAX;
  return (layer === "dvf" || layer === "permis" || layer === "copros") && z <= GROUP_MAX;
}

/** Tuile de vue large : mosaïque (+ étiquettes), zones PLU simplifiées ou regroupements numérotés. */
export async function renderWideTile(files: OverviewFiles, layer: TileLayer, z: number, x: number, y: number, filters: Filters = {}): Promise<Uint8Array | null> {
  if (layer === "mosaique") {
    const { cells, labels } = await mosaic(files, z, x, y, filters);
    return encode({ mosaique: cut(cells, z, x, y), "mosaique-nb": cut(labels, z, x, y) });
  }
  if (layer === "plu") {
    const idx = tileIndexSql("idx_plu_zones", z, x, y, [...LEVELS.plu_zones]);
    const res = await Promise.all(files.main.map((c) => c.execute({ sql: `select p.gid, p.typezone, p.libelle, p.libelong, p.geom from plu_zones p where p.gid in (${idx.sql})`, args: idx.args })));
    const seen = new Map<string, GeoJSON.Feature>(); // une zone de limite existe dans les deux départements
    for (const r of res.flatMap((q) => q.rows)) if (!seen.has(String(r[0]))) seen.set(String(r[0]), feat(decodeGeom(r[4] as ArrayBuffer), { id: String(r[0]), t: r[1] as string, l: r[2] as string, lg: r[3] as string }));
    return encode({ plu: cut([...seen.values()], z, x, y) });
  }
  const table = ({ dvf: "ventes", permis: "permis", copros: "copros" } as const)[layer as "dvf" | "permis" | "copros"];
  return encode({ [layer]: cut(await groups(files, table, z, x, y, filters), z, x, y) });
}

/** Génère la tuile vectorielle (MVT/pbf) d'une couche, ou `null` si elle est vide. */
export async function renderTile(layer: TileLayer, z: number, x: number, y: number, filters: Filters = {}): Promise<Uint8Array | null> {
  return encode({ [layer]: cut(await layerFeatures(layer, z, x, y, filters), z, x, y) });
}
