import { USAGE_LABELS, type Filters } from "./filters";

/** Filtres actifs en français courant, une étiquette par critère (affichées au-dessus des filtres et retirables une à une). */
export interface ActiveFilter { key: keyof Filters; label: string }

const n = (v: number) => v.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ");
const day = (d: string) => d.split("-").reverse().join("/");

function range(name: string, r: [number | null, number | null], unit = "", year = false): string {
  const f = (v: number) => (year ? String(v) : n(v)) + (unit ? ` ${unit}` : "");
  const [a, b] = r;
  if (a !== null && b !== null) return `${name} : ${year ? a : n(a)} à ${f(b)}`;
  if (a !== null) return year ? `${name} : depuis ${a}` : `${name} : ${f(a)} ou plus`;
  return year ? `${name} : jusqu'en ${b}` : `${name} : ${f(b!)} ou moins`;
}

const FLAG: Record<string, string> = { passoire: "Énergivore (F ou G)", divisible: "Terrain à diviser", monopropriete: "Immeuble à un seul propriétaire", dent_creuse: "Dent creuse" };
const PLU: Record<string, string> = { U: "Constructible", AU: "Futur constructible", A: "Agricole", N: "Naturel" };

export function describeFilters(f: Filters): ActiveFilter[] {
  const out: ActiveFilter[] = [];
  const add = (key: keyof Filters, label: string) => out.push({ key, label });
  if (f.usages?.length) add("usages", f.usages.map((u) => USAGE_LABELS[u] ?? u).join(" ou "));
  if (f.terrainNu) add("terrainNu", "Terrain nu");
  if (f.surfParcelle) add("surfParcelle", range("Terrain", f.surfParcelle, "m²"));
  if (f.emprise) add("emprise", range("Bâti au sol", f.emprise, "m²"));
  if (f.surfLibre) add("surfLibre", range("Terrain libre", f.surfLibre, "m²"));
  if (f.logements) add("logements", range("Logements", f.logements));
  if (f.annee) add("annee", range("Construit", f.annee, "", true));
  if (f.prix) add("prix", range("Prix de vente", f.prix, "€"));
  if (f.prixM2) add("prixM2", range("Prix au m²", f.prixM2, "€"));
  if (f.venduApres) add("venduApres", `Vendu depuis le ${day(f.venduApres)}`);
  if (f.venduAvant) add("venduAvant", `Vendu avant le ${day(f.venduAvant)}`);
  if (f.sansVente) add("sansVente", "Aucune vente connue");
  if (f.detention) add("detention", range("Années depuis la vente", f.detention));
  if (f.dpe?.length) add("dpe", `DPE ${f.dpe.join(", ")}`);
  if (f.plu?.length) add("plu", f.plu.map((p) => PLU[p]).join(" ou "));
  if (f.pm) add("pm", { societes: "Société privée", oui: "Société ou organisme public", non: "Ni société ni public" }[f.pm]);
  if (f.copro) add("copro", f.copro === "oui" ? "En copropriété" : "Hors copropriété");
  if (f.pmNom) add("pmNom", `Propriétaire : « ${f.pmNom} »`);
  if (f.pmForme) add("pmForme", `Forme : « ${f.pmForme} »`);
  if (f.scoreMin !== undefined) add("scoreMin", `Probabilité de vente : ${f.scoreMin} ou plus`);
  if (f.flags?.length) add("flags", f.flags.map((x) => FLAG[x]).join(" + "));
  return out;
}
