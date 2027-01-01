export const fmtEur = (n: number | null | undefined) => (n === null || n === undefined || Number.isNaN(n) ? "—" : `${Math.round(n).toLocaleString("fr-FR")} €`);
export const fmtM2 = (n: number | null | undefined) => (n === null || n === undefined || Number.isNaN(n) ? "—" : `${Math.round(n).toLocaleString("fr-FR")} m²`);
const AUTORISATIONS: Record<string, string> = { PC: "Permis de construire", DP: "Déclaration préalable", PA: "Permis d'aménager", PD: "Permis de démolir" };
/** « Permis de construire, logement » : nom complet d'une autorisation d'urbanisme. */
export const fmtPermis = (type: string | null | undefined, objet: string | null | undefined) =>
  [AUTORISATIONS[type ?? ""] ?? type ?? "Autorisation", objet === "logement" ? "logement" : objet === "local" ? "local d'activité" : null].filter(Boolean).join(", ");
const LOYERS: Record<string, string> = { appartement: "Appartement", appartement_t1_t2: "Appartement d'une ou deux pièces", appartement_t3_plus: "Appartement de trois pièces et plus", maison: "Maison" };
export const fmtLoyer = (type: string) => LOYERS[type] ?? type;
export const fmtDate = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
};
