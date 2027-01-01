import { airePolygones, dans, emprise, limitesDe, polygonesDe, versLocal } from "@/lib/faisabilite/geometrie";
import { MAX_PARCELLES, MAX_SURFACE, type Donnees, type Pt, type Terrain } from "@/lib/faisabilite/types";
import { clusterContiguous } from "@/lib/clusters";
import { decodeGeom } from "@/lib/geo/codec";
import { bboxOf, distanceToGeometry } from "@/lib/parcelle/geo";
import { cached, fetchJson, soft } from "../cache";
import { query } from "../db";
import { getBase } from "../parcelle/base";
import { getBati } from "../parcelle/bati";
import { getRisques } from "../parcelle/risques";
import { getUrbanisme } from "../parcelle/urbanisme";
import { getVentes } from "../parcelle/ventes";
import { withData } from "../shards";
import { ErreurEtude } from "./ia";
import type { RefReglement } from "./reglement";

type Feat<P = Record<string, string | null>> = { features: { properties: P; geometry: GeoJSON.Geometry }[] };
type Cad = Feat<{ idu: string; contenance: number | null; nom_com: string }>;
const API = "https://apicarto.ign.fr/api";
const autour = (b: [number, number, number, number], d: number): GeoJSON.Polygon => ({ type: "Polygon", coordinates: [[[b[0] - d, b[1] - d], [b[2] + d, b[1] - d], [b[2] + d, b[3] + d], [b[0] - d, b[3] + d], [b[0] - d, b[1] - d]]] });

const parcelle = (idu: string) =>
  cached(`faisa:p:${idu}`, 86400, async () => {
    const q = new URLSearchParams({ code_insee: idu.slice(0, 5), com_abs: idu.slice(5, 8), section: idu.slice(8, 10), numero: idu.slice(10) });
    return (await fetchJson<Cad>(`${API}/cadastre/parcelle?${q}`, { timeoutMs: 15000 })).features[0] ?? null;
  });

/** Parcelle à cet endroit ; une adresse tombe souvent sur la rue : on prend alors la plus proche à moins de 25 m. */
export async function parcelleA(lon: number, lat: number): Promise<string[]> {
  const d = 25 / 111320;
  const r = await soft(fetchJson<Cad>(`${API}/cadastre/parcelle?${new URLSearchParams({ geom: JSON.stringify(autour([lon, lat, lon, lat], d)) })}`, { timeoutMs: 15000 }));
  const p = (r?.features ?? []).map((f) => ({ idu: f.properties.idu, d: distanceToGeometry([lon, lat], f.geometry) })).sort((a, b) => a.d - b.d)[0];
  return p && p.d <= 25 ? [p.idu] : [];
}

/** Terrain et parcelles voisines, en mètres. */
export async function lireTerrain(idus: string[]): Promise<{ terrain: Terrain; commune: string | null; geo: GeoJSON.MultiPolygon }> {
  const choisies = await Promise.all([...new Set(idus)].slice(0, MAX_PARCELLES).map((i) => parcelle(i).catch(() => { throw new ErreurEtude("Le cadastre ne répond pas pour le moment. Réessayez dans quelques minutes."); })));
  if (choisies.some((p) => !p)) throw new ErreurEtude("Une des parcelles est introuvable au cadastre.");
  const parcelles = choisies.map((p) => p!);
  const geo: GeoJSON.MultiPolygon = { type: "MultiPolygon", coordinates: parcelles.flatMap((p) => (p.geometry.type === "Polygon" ? [p.geometry.coordinates] : (p.geometry as GeoJSON.MultiPolygon).coordinates)) };
  if (parcelles.length > 1) {
    const g = clusterContiguous(parcelles.map((p) => ({ id: p.properties.idu, rings: (p.geometry.type === "Polygon" ? [p.geometry.coordinates] : (p.geometry as GeoJSON.MultiPolygon).coordinates).map((c) => c[0]!) })));
    if (g.length !== 1 || g[0]!.length !== parcelles.length) throw new ErreurEtude("Les parcelles choisies doivent se toucher.");
  }
  const bb = bboxOf(geo);
  const f = versLocal([(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2]);
  const q = new URLSearchParams({ geom: JSON.stringify(autour(bb, 0.0003)), _limit: "500" });
  const cad = await fetchJson<Cad>(`${API}/cadastre/parcelle?${q}`, { timeoutMs: 20000 }).catch(() => { throw new ErreurEtude("Le cadastre ne répond pas pour le moment. Réessayez dans quelques minutes."); });
  const forme = (p: Cad["features"][number]) => ({ idu: p.properties.idu, contenance: p.properties.contenance, polygones: polygonesDe(p.geometry, f) });
  const mien = parcelles.map(forme), pris = new Set(mien.map((p) => p.idu));
  const voisines = cad.features.filter((p) => !pris.has(p.properties.idu)).map(forme);
  const terrain: Terrain = { origine: [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2], parcelles: mien, voisines, bati: [], limites: limitesDe(mien, voisines), surface: Math.round(airePolygones(mien.flatMap((p) => p.polygones))) };
  if (terrain.surface > MAX_SURFACE) throw new ErreurEtude(`Le terrain dépasse ${(MAX_SURFACE / 10_000).toLocaleString("fr-FR")} hectares : choisissez moins de parcelles.`);
  if (terrain.surface < 50) throw new ErreurEtude("Ce terrain est trop petit pour une étude.");
  return { terrain, commune: parcelles[0]!.properties.nom_com ?? null, geo };
}

/** Bâtiments du terrain et des parcelles voisines (base nationale des bâtiments). */
async function lireBati(t: Terrain): Promise<Terrain["bati"]> {
  const idus = [...t.parcelles, ...t.voisines].map((p) => p.idu).slice(0, 400);
  const rows = await query<{ geom: ArrayBuffer; h: number | null; niv: number | null }>(
    `select b.geom, coalesce(b.hauteur_mean, b.hauteur_max) as h, b.nb_niveau as niv from batiments b where b.bg_id in (select bg_id from bat_parcelle where idu in (${idus.map(() => "?").join(",")})) limit 600`, idus,
  );
  const f = versLocal(t.origine), miens = t.parcelles.flatMap((p) => p.polygones);
  return rows.flatMap((r) => polygonesDe(decodeGeom(r.geom), f).map((g) => {
    const contour = g[0]!.slice(0, -1);
    const c: Pt = [contour.reduce((s, p) => s + p[0], 0) / contour.length, contour.reduce((s, p) => s + p[1], 0) / contour.length];
    return { contour, hauteur: Math.round(r.h ?? (r.niv ?? 2) * 3), surTerrain: dans(c, miens) || contour.filter((p) => dans(p, miens)).length > contour.length / 2 };
  }));
}

/** Part du terrain couverte par chaque zone du plan d'urbanisme, mesurée sur une grille de points. */
function partsZones(t: Terrain, zones: Feat["features"]) {
  const miens = t.parcelles.flatMap((p) => p.polygones), f = versLocal(t.origine);
  const [x0, y0, x1, y1] = emprise(miens.flatMap((g) => g[0]!));
  const pas = Math.max(0.5, Math.sqrt(((x1 - x0) * (y1 - y0)) / 2500));
  const pts: Pt[] = [];
  for (let x = x0 + pas / 2; x < x1; x += pas) for (let y = y0 + pas / 2; y < y1; y += pas) if (dans([x, y], miens)) pts.push([x, y]);
  return zones.map((z) => ({ z: z.properties, part: Math.round((pts.filter((p) => dans(p, polygonesDe(z.geometry, f))).length / Math.max(1, pts.length)) * 100) })).filter((z) => z.part >= 3).sort((a, b) => b.part - a.part);
}

const uniques = (a: (string | null | undefined)[]) => [...new Set(a.map((s) => s?.replace(/\s+/g, " ").trim()).filter((s): s is string => Boolean(s)))].slice(0, 25);

/** Tout ce que l'on sait du terrain, à partir de sources publiques. Une source muette laisse un vide, jamais une erreur. */
export async function rassembler(idus: string[]): Promise<{ donnees: Donnees; refs: RefReglement[]; debut: number | null }> {
  const { terrain, commune, geo } = await lireTerrain(idus);
  const g = JSON.stringify(geo), insee = idus[0]!.slice(0, 5);
  const gpu = (e: string) => soft(fetchJson<Feat>(`${API}/gpu/${e}?${new URLSearchParams({ geom: g })}`, { timeoutMs: 20000 }));
  const pts = [terrain.origine, ...geo.coordinates.flatMap((p) => p[0]!).filter((_, i, a) => i % Math.max(1, Math.ceil(a.length / 20)) === 0)];
  const [zones, surf, lin, pct, sup, mun, alti, fiche] = await Promise.all([
    gpu("zone-urba"), gpu("prescription-surf"), gpu("prescription-lin"), gpu("prescription-pct"), gpu("assiette-sup-s"),
    soft(fetchJson<{ features: { properties: { is_rnu: boolean } }[] }>(`${API}/gpu/municipality?insee=${insee}`)),
    soft(fetchJson<{ elevations: number[] }>(`https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?${new URLSearchParams({ lon: pts.map((p) => p[0]!.toFixed(6)).join("|"), lat: pts.map((p) => p[1]!.toFixed(6)).join("|"), resource: "ign_rge_alti_wld", zonly: "true", delimiter: "|" })}`)),
    withData({ idus: [idus[0]!], near: true }, async () => {
      const base = await getBase(idus[0]!);
      if (!base) return null;
      const [bati, risques, urba, appart, maison, contours] = await Promise.all([soft(getBati(base)), soft(getRisques(base)), soft(getUrbanisme(base)), soft(getVentes(base, 1000, "Appartement")), soft(getVentes(base, 1000, "Maison")), soft(lireBati(terrain))]);
      return { base, bati, risques, urba, appart, maison, contours };
    }).catch((e) => (console.warn("[faisabilite] fiche", e instanceof Error ? e.message : e), null)),
  ]);
  // Sans le zonage, l'étude ne vaudrait rien : mieux vaut s'arrêter avant de la payer
  if (!zones) throw new ErreurEtude("Le Géoportail de l'urbanisme ne répond pas. Réessayez un peu plus tard.");
  const manque = [!(surf && lin && pct) && "prescriptions d'urbanisme", !sup && "servitudes", ...(fiche?.risques ? fiche.risques.manque.map((m) => `risques (${m})`) : ["risques"])].filter((x) => typeof x === "string");
  terrain.bati = fiche?.contours ?? [];
  const parts = partsZones(terrain, zones.features);
  const alts = (alti?.elevations ?? []).filter((v) => v > -100 && v < 5000);
  const prix = [["Appartement", fiche?.appart], ["Maison", fiche?.maison]] as const;
  const ancre = Number(parts[0]?.z.nomfic?.match(/#page=(\d+)/)?.[1] ?? parts[0]?.z.urlfic?.match(/#page=(\d+)/)?.[1]);
  return {
    refs: parts.map(({ z }) => ({ partition: z.partition ?? null, docId: z.gpu_doc_id ?? null, nomfic: z.nomfic ?? null, urlfic: z.urlfic ?? null })),
    debut: Number.isInteger(ancre) ? ancre - 1 : null,
    donnees: {
      adresse: fiche?.base.address ?? null, commune: fiche?.base.commune ?? commune, insee, centre: terrain.origine,
      zones: parts.map(({ z, part }) => ({ libelle: z.libelle ?? "?", nom: z.libelong ?? null, type: z.typezone ?? null, part })),
      rnu: Boolean(mun?.features[0]?.properties.is_rnu),
      prescriptions: uniques([surf, lin, pct].flatMap((x) => x?.features.map((f) => f.properties.libelle ?? f.properties.txt) ?? [])),
      servitudes: uniques(sup?.features.map((f) => [f.properties.typeass ?? f.properties.suptype?.toUpperCase(), f.properties.nomsuplitt].filter(Boolean).join(" : ")) ?? []),
      risques: (fiche?.risques?.items ?? []).map((r) => ({ label: r.label, niveau: r.level ?? null, detail: r.detail?.slice(0, 400) ?? null })),
      manque,
      pente: alts.length > 2 ? { min: Math.round(Math.min(...alts) * 10) / 10, max: Math.round(Math.max(...alts) * 10) / 10 } : null,
      bati: (fiche?.bati ?? []).slice(0, 10).map((b) => ({ annee: b.anneeConstruction, niveaux: b.nbNiveaux, logements: b.nbLogements, surface: b.surfaceSol, usage: b.usage })),
      prix: prix.flatMap(([type, v]) => (v?.stats.medianPrixM2 && v.stats.n >= 5 ? [{ type, median: v.stats.medianPrixM2, n: v.stats.n }] : [])),
      permis: (fiche?.urba?.permisProches ?? []).map((p) => ({ date: p.date, logements: p.logements, distance: p.distance })),
      reglement: null, terrain,
    },
  };
}
