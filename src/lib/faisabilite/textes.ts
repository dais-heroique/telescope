import { HYPOTHESES } from "./calcul";
import { MESURES, type Donnees, type Mesure, type Regle, type Resultat, type Scenario } from "./types";

/** Libellés communs à la page et au PDF. */
export const m2 = (v: number) => `${Math.round(v).toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ")} m²`;
export const euros = (v: number) => (v >= 1e6 ? `${(v / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} M€` : `${Math.round(v / 1000).toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ")} 000 €`);
export const AVIS: Record<Resultat["constructible"], string> = { oui: "Constructible", sous_conditions: "Constructible sous conditions", non: "Non constructible", inconnu: "À confirmer en mairie" };
/** Ce que l'étude n'a pas pu lire ; vide si tout a répondu. */
export const sansReponse = (d: Donnees) => (d.manque?.length ? `Sans réponse des services officiels au moment de l'étude : ${d.manque.join(", ")}. À vérifier avant de conclure.` : "");
export const AVERTISSEMENT = "Première étude indicative, préparée automatiquement à partir de données publiques. Ce n'est ni un projet d'architecte, ni un certificat d'urbanisme. Faites confirmer les règles en mairie avant de vous engager.";
export const REFERENCES = `Bases du calcul : ${HYPOTHESES.etage} m par niveau, surface de plancher à ${HYPOTHESES.planchers * 100} % du volume bâti, surface habitable à ${HYPOTHESES.habitable.collectif * 100} % des planchers en collectif et ${HYPOTHESES.habitable.maisons * 100} % en maison, ${HYPOTHESES.m2ParPlace} m² par place de parking. Valeur des logements : surface habitable multipliée par le prix médian des ventes voisines, neuf et ancien confondus.`;

export const niveaux = (n: number) => (n <= 1 ? "Plain-pied" : `R+${n - 1}`);
export const lignes = (s: Scenario): [string, string][] => [
  ["Hauteur", `${niveaux(s.niveaux)}, environ ${s.hauteur} m`],
  ["Emprise au sol", m2(s.emprise) + (s.empriseGardee ? ` + ${m2(s.empriseGardee)} gardés` : "")],
  ["Surface de plancher", m2(s.sdp)],
  ...(s.logements ? ([["Logements", `${s.logements}, en moyenne ${s.type === "maisons" ? m2(s.shab / s.logements) : m2(s.taille_logement_m2)}`], ["Surface habitable", m2(s.shab)]] as [string, string][]) : []),
  ...(s.surfaceActivite ? ([["Commerce, bureaux ou activité", m2(s.surfaceActivite)]] as [string, string][]) : []),
  ["Parking", s.placesRequises ? `${s.placesRequises} place${s.placesRequises > 1 ? "s" : ""}, dont ${s.placesSol} au sol` : "Aucune place demandée"],
  ["Espaces libres", `${m2(s.vert)} (${s.vertPct} %)`],
  ...(s.valeurVente ? ([["Valeur des logements", `environ ${euros(s.valeurVente)}`]] as [string, string][]) : []),
];
/** Règles chiffrées à montrer : celles de l'étude (une étude ancienne peut en avoir moins), sans le parking d'activité quand aucun projet n'en a. */
export const mesuresDe = (r: Resultat) => (Object.keys(MESURES) as Mesure[]).filter((m) => r.retenues[m] && (m !== "m2_par_place_activite" || r.retenues[m].origine !== "hypothese" || r.scenarios.some((s) => s.surfaceActivite > 0)));
export const valeurRegle = (r: Resultat["retenues"], m: Mesure) => (r[m].valeur === null ? "Pas de limite chiffrée" : r[m].valeur === 0 && (m === "stationnement_par_logement" || m === "m2_par_place_activite") ? "Aucune place exigée" : `${r[m].valeur!.toLocaleString("fr-FR")}${MESURES[m].unite ? ` ${MESURES[m].unite}` : ""}`);
export const origineRegle = (r: Resultat, m: Mesure) => {
  if (r.retenues[m].origine === "hypothese") return "Supposé";
  if (r.retenues[m].origine === "libre") return "Aucun chiffre écrit";
  return r.regles.some((x) => x.mesure === m && x.valeur === r.retenues[m].valeur && x.verifiee) ? "Lu dans le règlement" : "À vérifier";
};
export const source = (r: Regle) => [r.article, r.page ? `page ${r.page}` : null].filter(Boolean).join(", ");
export const zonesTexte = (d: Donnees) => (d.zones.length ? d.zones.map((z) => `${z.libelle}${d.zones.length > 1 ? ` (${z.part} %)` : ""}`).join(", ") : d.rnu ? "pas de plan local : règlement national" : "zone inconnue");
