import { z } from "zod";

/**
 * Filtres combinables de la carte / liste / export. Un seul schéma, partagé par :
 *  - la route de tuiles (`/api/tiles/...?f=`)
 *  - la recherche (liste virtualisée) et l'export CSV/Excel
 * Les valeurs sont validées par Zod puis converties en SQL **paramétré** (aucune interpolation de valeur utilisateur).
 */
const range = z.tuple([z.number().nullable(), z.number().nullable()]);

export const DPE_LABELS = ["A", "B", "C", "D", "E", "F", "G"] as const;
export const PLU_TYPES = ["U", "AU", "A", "N"] as const;
export const USAGES = ["Résidentiel individuel", "Résidentiel collectif", "Tertiaire", "Secondaire", "Primaire", "Dépendance"] as const;
/** Libellés lisibles des usages BDNB (Secondaire = industrie/entrepôt, Primaire = agricole). */
export const USAGE_LABELS: Record<string, string> = { "Résidentiel individuel": "Maison", "Résidentiel collectif": "Immeuble", Tertiaire: "Bureaux, commerces", Secondaire: "Entrepôt, industrie", Primaire: "Agricole", Dépendance: "Garage, annexe" };
export const FLAGS = ["passoire", "divisible", "monopropriete", "dent_creuse"] as const;

/** Classe de zone PLU (U, AU, A, N) déduite de `typezone` (U, AUc, AUs, A, Ah, N, Nh…). */
export const PLU_CLASS_SQL = `(case when f.plu_type like 'AU%' then 'AU' when f.plu_type like 'A%' then 'A' when f.plu_type like 'N%' then 'N' when f.plu_type like 'U%' then 'U' end)`;

/** Société privée (SCI, SAS, SARL, SA…) : exclut associations, GFA, syndicats, collectivités. */
export const SOCIETE_SQL = `(f.is_pm = 1 and f.pm_groupe = 'personnes morales non remarquables' and (f.pm_forme like 'Soci%' or f.pm_forme like 'SAS%' or f.pm_forme like 'SA %' or f.pm_forme like 'SARL%' or f.pm_forme like 'EURL%' or f.pm_forme like 'Autre soci%'))`;

export const filtersSchema = z
  .object({
    usages: z.array(z.string().max(60)).max(10).optional(),
    surfParcelle: range.optional(), // m²
    emprise: range.optional(), // m² bâtis au sol
    surfLibre: range.optional(), // m²
    prix: range.optional(), // € dernière vente
    prixM2: range.optional(), // €/m² dernière vente
    venduApres: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    venduAvant: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    sansVente: z.literal(true).optional(), // aucune vente enregistrée (base DVF : 5 dernières années)
    terrainNu: z.literal(true).optional(), // aucun bâtiment sur la parcelle
    detention: range.optional(), // années depuis la dernière mutation
    dpe: z.array(z.enum(DPE_LABELS)).max(7).optional(),
    plu: z.array(z.enum(PLU_TYPES)).max(4).optional(),
    annee: range.optional(), // année de construction
    logements: range.optional(), // nb de logements
    pm: z.enum(["oui", "non", "societes"]).optional(), // personne morale : toutes / aucune / sociétés privées (hors public)
    pmNom: z.string().trim().min(2).max(80).optional(),
    pmForme: z.string().trim().min(2).max(80).optional(),
    copro: z.enum(["oui", "non"]).optional(),
    scoreMin: z.number().min(0).max(100).optional(),
    flags: z.array(z.enum(FLAGS)).max(4).optional(),
  })
  .strict();

/** Lit un nombre tapé à la française : « 10 000 », « 10.000 », « 2,5 », « 1500 m² ». `null` si vide ou illisible. */
export function parseNumber(raw: string): number | null {
  let s = raw.replace(/[\s\u00a0\u202f']/g, "").replace(/(m²|m2|€|ans?)(\/m²|\/m2)?$/i, "");
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");
  s = s.replace(",", ".");
  return s !== "" && Number.isFinite(Number(s)) ? Number(s) : null;
}

export type Filters = z.infer<typeof filtersSchema>;

export function parseFilters(raw: string | null | undefined): Filters {
  if (!raw) return {};
  if (raw.length > 4000) throw new Error("filtres trop volumineux");
  const json = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  return filtersSchema.parse(json);
}

export function encodeFilters(f: Filters): string {
  const clean = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0)));
  return Object.keys(clean).length ? btoa(unescape(encodeURIComponent(JSON.stringify(clean)))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "") : "";
}

export interface SqlWhere {
  /** Fragment SQL (« and (…) and (…) » ou vide), alias de table `f` = parcelles. Paramètres positionnels `?`. */
  text: string;
  params: (string | number)[];
}

/** Convertit les filtres en conditions SQL (SQLite) paramétrées par `?`. Aucune valeur utilisateur n'est interpolée. */
export function buildWhere(filters: Filters): SqlWhere {
  const parts: string[] = [];
  const params: SqlWhere["params"] = [];
  const add = (cond: string, ...vals: (string | number)[]) => {
    parts.push(cond);
    params.push(...vals);
  };
  const between = (col: string, r: [number | null, number | null] | undefined) => {
    if (!r) return;
    if (r[0] !== null) add(`${col} >= ?`, r[0]);
    if (r[1] !== null) add(`${col} <= ?`, r[1]);
  };
  const inList = (col: string, vals: string[]) => add(`${col} in (${vals.map(() => "?").join(",")})`, ...vals);
  const likeEsc = (v: string) => `%${v.replace(/[%_\\]/g, "\\$&")}%`;

  if (filters.usages?.length) inList("f.usage_principal", filters.usages);
  between("f.contenance", filters.surfParcelle);
  between("f.emprise_bati", filters.emprise);
  between("f.surface_libre", filters.surfLibre);
  between("f.last_sale_price", filters.prix);
  between("f.last_sale_prix_m2", filters.prixM2);
  if (filters.venduApres) add("f.last_sale_date >= ?", filters.venduApres);
  if (filters.venduAvant) add("f.last_sale_date <= ?", filters.venduAvant);
  if (filters.terrainNu) add("coalesce(f.emprise_bati, 0) = 0 and f.usage_principal is null");
  if (filters.sansVente) add("f.last_sale_date is null");
  between("f.hold_years", filters.detention);
  if (filters.dpe?.length) inList("f.dpe_latest", filters.dpe);
  if (filters.plu?.length) inList(PLU_CLASS_SQL, filters.plu);
  between("f.annee_construction", filters.annee);
  between("f.nb_logements", filters.logements);
  if (filters.pm === "oui") add("f.is_pm = 1");
  if (filters.pm === "non") add("f.is_pm = 0");
  if (filters.pm === "societes") add(SOCIETE_SQL);
  if (filters.pmNom) add("f.pm_denomination like ? escape '\\'", likeEsc(filters.pmNom));
  if (filters.pmForme) add("f.pm_forme like ? escape '\\'", likeEsc(filters.pmForme));
  if (filters.copro === "oui") add("f.is_copro = 1");
  if (filters.copro === "non") add("f.is_copro = 0");
  if (filters.scoreMin !== undefined) add("f.score >= ?", filters.scoreMin);
  for (const flag of filters.flags ?? []) {
    add({ passoire: "f.is_passoire = 1", divisible: "f.is_divisible = 1", monopropriete: "f.is_monopropriete = 1", dent_creuse: "f.is_dent_creuse = 1" }[flag]);
  }
  return { text: parts.map((x) => ` and (${x})`).join(""), params };
}
