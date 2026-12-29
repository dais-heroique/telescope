import { axeDe, dans, distanceSegment, Implantation } from "./geometrie";
import { MESURES, type Donnees, type Idee, type Mesure, type Pt, type Regle, type Regles, type Scenario, type Terrain, type TypeProjet } from "./types";

/**
 * Tous les chiffres d'une étude sont calculés ici, à partir de la vraie forme du terrain et des règles retenues. L'IA lit le règlement et
 * propose des idées ; elle ne fait aucun calcul.
 */
export const HYPOTHESES = {
  etage: 3, // m par niveau
  planchers: 0.9, // surface de plancher ÷ (emprise × niveaux) : murs extérieurs et vides
  habitable: { maisons: 0.92, collectif: 0.85, mixte: 0.85, activite: 0.88, equipement: 0.85 } satisfies Record<TypeProjet, number>,
  m2ParPlace: 25, // place de parking avec sa circulation
} as const;

/** Sans texte lisible : valeurs prudentes, toujours signalées comme supposées. */
const SUPPOSEES: Partial<Record<Mesure, number>> = { emprise_max_pct: 40, hauteur_max_m: 9, recul_voie_m: 5, recul_limites_m: 3, distance_batiments_m: 8, espaces_verts_min_pct: 20, stationnement_par_logement: 1, m2_par_place_activite: 50 };
/** Règlement lu mais muet sur ce point : seules ces valeurs restent supposées, le reste est sans limite écrite. */
const DE_BASE: Partial<Record<Mesure, number>> = { distance_batiments_m: 4, stationnement_par_logement: 1, m2_par_place_activite: 50 };
const BORNES: Record<Mesure, [number, number]> = {
  emprise_max_pct: [0, 100], hauteur_max_m: [0, 200], niveaux_max: [0, 60], recul_voie_m: [0, 100], profondeur_max_m: [6, 200], recul_limites_m: [0, 50], distance_batiments_m: [0, 50],
  espaces_verts_min_pct: [0, 100], stationnement_par_logement: [0, 5], m2_par_place_activite: [0, 1000],
};

/** Une valeur par règle chiffrée : la plus contraignante parmi celles lues dans le règlement. Pour le parking d'activité, 0 veut dire « aucune place exigée ». */
export function retenir(regles: Pick<Regle, "mesure" | "valeur">[], lu: boolean): Regles {
  return Object.fromEntries((Object.keys(MESURES) as Mesure[]).map((m) => {
    const v = regles.filter((r) => r.mesure === m && r.valeur !== null && Number.isFinite(r.valeur) && r.valeur >= BORNES[m][0] && r.valeur <= BORNES[m][1]).map((r) => r.valeur!).filter((x, _, l) => m !== "m2_par_place_activite" || x > 0 || l.every((y) => y === 0));
    if (v.length) return [m, { valeur: MESURES[m].sens === "max" ? Math.min(...v) : Math.max(...v), origine: "reglement" }];
    const h = (lu ? DE_BASE : SUPPOSEES)[m];
    return [m, h === undefined ? { valeur: null, origine: "libre" } : { valeur: h, origine: "hypothese" }];
  })) as Regles;
}

const borne = (v: number, a: number, b: number) => Math.min(b, Math.max(a, Number.isFinite(v) ? v : a));
const distanceContour = (p: Pt, c: Pt[]) => (dans(p, [[c]]) ? 0 : Math.min(...c.map((a, i) => distanceSegment(p, a, c[(i + 1) % c.length]!))));

/** Niveaux possibles sous la hauteur maximale (au moins un). */
export function niveauxPossibles(r: Regles, demande: number) {
  const parHauteur = r.hauteur_max_m.valeur === null ? Infinity : Math.max(1, Math.floor((r.hauteur_max_m.valeur + 0.2) / HYPOTHESES.etage));
  return Math.max(1, Math.min(Math.round(borne(demande, 1, 30)), parHauteur, r.niveaux_max.valeur ? Math.floor(r.niveaux_max.valeur) : Infinity));
}

export function calculer(t: Terrain, r: Regles, idee: Idee, demolir: boolean, prix: Donnees["prix"]): Scenario {
  const niveaux = niveauxPossibles(r, idee.niveaux);
  const alertes: string[] = [];
  const garde = demolir ? [] : t.bati.filter((b) => b.surTerrain).map((b) => b.contour);
  const polygones = t.parcelles.flatMap((p) => p.polygones);
  // La grille avance par demi-mètres : un quart de mètre de marge pour que le bord du bâtiment, et pas le centre du carreau, respecte le recul
  const recul = (voie: boolean) => { const v = (voie ? r.recul_voie_m.valeur : r.recul_limites_m.valeur) ?? 0; return v > 0 ? v + 0.25 : 0; };
  const rues = t.limites.filter((l) => l.voie);
  const depuisRue = (p: Pt) => (rues.length ? Math.min(...rues.map((l) => distanceSegment(p, l.a, l.b))) : 0);
  const profondeur = r.profondeur_max_m?.valeur ?? Infinity;
  const ecart = Math.max(4, r.distance_batiments_m.valeur ?? 0);

  const empriseGardee = garde.reduce((s, c) => s + Math.abs(c.reduce((q, p, i) => { const n = c[(i + 1) % c.length]!; return q + p[0] * n[1] - n[0] * p[1]; }, 0) / 2), 0);
  const plafondRegle = t.surface * ((r.emprise_max_pct.valeur ?? 100) / 100);
  const plafondVert = t.surface * (1 - (r.espaces_verts_min_pct.valeur ?? 0) / 100);
  const possible = Math.max(0, Math.min(plafondRegle, plafondVert) - empriseGardee);
  const cible = possible * (borne(idee.part_emprise_pct, 10, 100) / 100);

  const axe = axeDe(t.limites);
  const zone = new Implantation(t, axe, (p) => dans(p, polygones) && t.limites.every((l) => distanceSegment(p, l.a, l.b) >= recul(l.voie)) && depuisRue(p) <= profondeur && garde.every((c) => distanceContour(p, c) >= ecart), depuisRue);
  const batiments: Scenario["batiments"] = [];
  let reste = cible, plein = false;
  const maisons = idee.type === "maisons";
  const taille = borne(idee.taille_logement_m2, 18, 250);
  const auSolMaison = borne(taille / (niveaux * HYPOTHESES.planchers * HYPOTHESES.habitable.maisons), 40, 180);
  for (let i = 0; i < 60 && reste >= 40; i++) {
    const b = maisons
      ? zone.poser({ profondeurs: [9, 8, 7, 6], lMin: 6, lMax: Math.max(7, auSolMaison / 8), max: Math.min(reste, auSolMaison), ecart })
      : zone.poser({ profondeurs: idee.type === "collectif" || idee.type === "mixte" ? [14, 13, 12, 11, 10, 9, 8, 7, 6] : [24, 18, 15, 12, 10, 8, 7, 6], lMin: 6, lMax: idee.type === "activite" ? 60 : 36, max: reste, ecart });
    if (!b || b.surface < 35) { plein = true; break; }
    batiments.push({ contour: b.contour, surface: Math.round(b.surface) });
    reste -= b.surface;
  }

  const empriseNeuve = batiments.reduce((s, b) => s + b.surface, 0);
  const sdp = empriseNeuve * niveaux * HYPOTHESES.planchers;
  const habitat = maisons || idee.type === "collectif" || idee.type === "mixte";
  const partActivite = !habitat ? 1 : idee.type === "mixte" ? borne(idee.part_activite_pct, 5, 90) / 100 : 0;
  const surfaceActivite = sdp * partActivite * HYPOTHESES.habitable.activite;
  const shab = sdp * (1 - partActivite) * HYPOTHESES.habitable[idee.type];
  const logements = !habitat ? 0 : maisons ? batiments.length : Math.floor(shab / taille);
  const placesRequises = Math.ceil(logements * (r.stationnement_par_logement.valeur ?? 0) + (surfaceActivite > 0 && r.m2_par_place_activite.valeur !== 0 ? surfaceActivite / (r.m2_par_place_activite.valeur ?? 50) : 0));

  // Parking au sol sur ce qui reste, en gardant la part d'espaces verts
  const solDisponible = Math.max(0, plafondVert - empriseGardee - empriseNeuve);
  const occupes = [...batiments.map((b) => b.contour), ...garde];
  const sol = new Implantation(t, axe, (p) => dans(p, polygones) && t.limites.every((l) => distanceSegment(p, l.a, l.b) >= 0.5) && occupes.every((c) => distanceContour(p, c) >= 1.5));
  const parkings: Pt[][] = [];
  let aGarer = Math.min(placesRequises * HYPOTHESES.m2ParPlace, solDisponible), pose = 0;
  for (let i = 0; i < 12 && aGarer >= 12; i++) {
    const b = sol.poser({ profondeurs: placesRequises > 6 ? [16, 11, 5] : [5], lMin: 2.5, lMax: 60, max: aGarer + 2, ecart: 1 });
    if (!b) break;
    parkings.push(b.contour);
    aGarer -= b.surface;
    pose += b.surface;
  }
  const placesSol = Math.min(placesRequises, Math.floor(pose / HYPOTHESES.m2ParPlace + 0.3));
  const vert = Math.max(0, t.surface - empriseGardee - empriseNeuve - pose);

  if (!batiments.length) alertes.push("Aucun bâtiment ne tient sur ce terrain avec ces reculs.");
  else if (plein && empriseNeuve < cible * 0.75) alertes.push("Ce sont les règles d'implantation et la forme du terrain qui limitent la taille du bâtiment au sol.");
  if (niveaux < Math.round(idee.niveaux)) alertes.push(`Hauteur ramenée à ${niveaux} niveau${niveaux > 1 ? "x" : ""} pour respecter le règlement.`);
  if (placesSol < placesRequises) alertes.push(`${placesRequises - placesSol} place${placesRequises - placesSol > 1 ? "s" : ""} de parking à trouver en sous-sol, ou programme à réduire.`);

  const marche = prix.find((p) => p.type === (maisons ? "Maison" : "Appartement"));
  return {
    ...idee, niveaux, taille_logement_m2: Math.round(taille), part_activite_pct: Math.round(partActivite * 100),
    batiments, parkings, hauteur: niveaux * HYPOTHESES.etage,
    emprise: Math.round(empriseNeuve), empriseGardee: Math.round(empriseGardee), sdp: Math.round(sdp), shab: Math.round(shab), surfaceActivite: Math.round(surfaceActivite), logements,
    placesRequises, placesSol, vert: Math.round(vert), vertPct: Math.round((vert / t.surface) * 100),
    valeurVente: marche && shab > 0 ? Math.round((shab * marche.median) / 10_000) * 10_000 : null,
    alertes,
  };
}
