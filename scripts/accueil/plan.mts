/**
 * Fabrique le plan de la page d'accueil (src/config/accueil/plan.json) à partir d'un vrai quartier du cadastre.
 * Usage : npx tsx scripts/accueil/plan.mts <morceau.db> [lon lat]   (coin sud-ouest ; morceau téléchargé depuis une release data-<dep>)
 * Rien n'identifie les parcelles dans le fichier produit : ni référence, ni adresse, ni coordonnées.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@libsql/client";
import { decodeGeom, toMultiPolygon } from "../../src/lib/geo/codec";

const [file, lon0 = "6.1511", lat0 = "45.9062"] = process.argv.slice(2);
const LON = Number(lon0), LAT = Number(lat0), W = 760, H = 560;
const ky = 111_320, kx = ky * Math.cos((LAT * Math.PI) / 180);
const db = createClient({ url: `file:${file}` });
const pad = 0.0012;
const inBox = `lon between ${LON - pad} and ${LON + W / kx + pad} and lat between ${LAT - pad} and ${LAT + H / ky + pad}`;

const path = (g: GeoJSON.Geometry) =>
  toMultiPolygon(g)
    .flatMap((poly) => poly)
    .map((ring) => {
      const pts = ring.map(([x, y]) => [Math.round((x! - LON) * kx * 2) / 2, Math.round((H - (y! - LAT) * ky) * 2) / 2] as const);
      if (!pts.some(([x, y]) => x > 0 && x < W && y > 0 && y < H)) return "";
      const out = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1]![0] || p[1] !== pts[i - 1]![1]).slice(0, -1);
      return out.length < 3 ? "" : `M${out.map((p) => p.join(" ")).join("L")}Z`;
    })
    .join("");

const rows = (await db.execute(`select geom, contenance c, usage_principal u, dpe_latest d, emprise_bati e, is_pm, pm_groupe g, last_sale_date s from parcelles where ${inBox}`)).rows;
const parcelles = rows
  .map((r) => {
    const maison = r.u === "Résidentiel individuel";
    const flags =
      (maison && Number(r.c) >= 1000 ? 1 : 0) |
      (!r.u && !Number(r.e) && Number(r.c) >= 300 ? 2 : 0) |
      (maison && (r.d === "F" || r.d === "G") ? 4 : 0) |
      (r.is_pm === 1 && r.g === "personnes morales non remarquables" ? 8 : 0) |
      (r.s ? 16 : 0);
    return [path(decodeGeom(r.geom as unknown as Uint8Array)), flags] as const;
  })
  .filter(([d]) => d);
const bati = (await db.execute(`select geom from batiments where bg_id in (select bg_id from bat_parcelle where idu in (select idu from parcelles where ${inBox}))`)).rows.map((r) => path(decodeGeom(r.geom as unknown as Uint8Array))).join("");

mkdirSync("src/config/accueil", { recursive: true });
writeFileSync("src/config/accueil/plan.json", JSON.stringify({ w: W, h: H, parcelles, bati }));
console.log(parcelles.length, "parcelles", [1, 2, 4, 8, 16].map((f) => parcelles.filter((p) => p[1] & f).length));
