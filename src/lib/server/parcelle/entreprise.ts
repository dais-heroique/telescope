import { distanceToGeometry } from "@/lib/parcelle/geo";
import type { BusinessReport, Occupant, ParcelBase } from "@/lib/parcelle/types";
import { query } from "../db";
import { establishmentsNear } from "../entreprises";

/** Un établissement est géocodé à sa porte, parfois sur le trottoir : on tolère quelques mètres hors de la parcelle. */
const ON_SITE_M = 6;

const street = (a: string | null | undefined) =>
  (a ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\b\d{5}\b.*$/, "").replace(/\b(DE|DU|DES|LA|LE|LES|L|D)\b/g, " ").replace(/[^A-Z0-9]+/g, " ").trim();

/** Occupants : établissements en activité SUR la parcelle, séparés des voisins ; plus les DPE tertiaires rattachés. */
export async function getEntreprise(base: ParcelBase): Promise<BusinessReport> {
  // rayon suffisant pour couvrir toute la parcelle depuis son centre, plus le voisinage immédiat
  const kx = 111320 * Math.cos((base.centroid[1] * Math.PI) / 180);
  const half = Math.hypot((base.bbox[2] - base.bbox[0]) * kx, (base.bbox[3] - base.bbox[1]) * 110574) / 2;
  const radius = Math.round(Math.min(400, Math.max(40, half + 25)));
  const near = await establishmentsNear(base.centroid[0], base.centroid[1], radius);
  const here = street(base.address);
  const occupants: Occupant[] = (near?.items ?? [])
    .map(({ lon, lat, ...e }) => ({
      ...e,
      onSite: (lon !== null && lat !== null && distanceToGeometry([lon, lat], base.geometry) <= ON_SITE_M) || (/^\d/.test(here) && street(e.adresse).startsWith(here)),
    }))
    // même enseigne déclarée plusieurs fois à la même adresse : une seule ligne
    .filter((o, i, all) => all.findIndex((x) => x.siren === o.siren && x.name === o.name && x.adresse === o.adresse) === i)
    .sort((a, b) => Number(b.onSite) - Number(a.onSite) || Number(a.individual) - Number(b.individual) || a.name.localeCompare(b.name, "fr"));
  const dpeTertiaire =
    base.mode === "imported"
      ? (await query<{ numero_dpe: string; date_dpe: string | null; etiquette_dpe: string; type_batiment: string | null; surface: number | null; adresse: string | null }>("select numero_dpe, date_dpe, etiquette_dpe, type_batiment, surface, adresse from dpe where idu = ? and kind = 'tertiaire' order by date_dpe desc limit 20", [base.idu])).map((r) => ({ numero: r.numero_dpe, date: r.date_dpe, etiquette: r.etiquette_dpe, secteur: r.type_batiment, surface: r.surface, adresse: r.adresse }))
      : [];
  return { available: near !== null, source: near?.source ?? "SIRENE", occupants: [...occupants.filter((o) => o.onSite).slice(0, 60), ...occupants.filter((o) => !o.onSite).slice(0, 15)], dpeTertiaire, radius };
}
