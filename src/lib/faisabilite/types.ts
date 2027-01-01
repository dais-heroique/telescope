/** Types partagés serveur ↔ client des études de faisabilité. Les plans sont en mètres, dans un repère local (x vers l'est, y vers le nord). */
export type Pt = [number, number];

export const PROGRAMMES = {
  logements: "Logements collectifs",
  maisons: "Maisons individuelles",
  mixte: "Logements et commerces",
  activite: "Bureaux, commerces ou activité",
  equipement: "Équipement (santé, école, sport…)",
} as const;
export type Programme = keyof typeof PROGRAMMES;
export const MAX_PARCELLES = 10;
export const MAX_SURFACE = 60_000;

export interface Batiment { contour: Pt[]; hauteur: number; surTerrain: boolean }
export interface Terrain {
  /** Origine du repère : longitude, latitude. */
  origine: Pt;
  parcelles: { idu: string; contenance: number | null; polygones: Pt[][][] }[];
  voisines: { idu: string; contenance: number | null; polygones: Pt[][][] }[];
  bati: Batiment[];
  /** Côtés du terrain ; `voie` : pas de parcelle de l'autre côté, donc une rue ou un espace public. */
  limites: { a: Pt; b: Pt; voie: boolean }[];
  surface: number;
}

/** Règles chiffrées utilisées pour le calcul. */
export const MESURES = {
  emprise_max_pct: { nom: "Emprise au sol maximale", unite: "%", sens: "max" },
  hauteur_max_m: { nom: "Hauteur maximale", unite: "m", sens: "max" },
  niveaux_max: { nom: "Nombre de niveaux maximal", unite: "", sens: "max" },
  recul_voie_m: { nom: "Recul par rapport à la rue", unite: "m", sens: "min" },
  profondeur_max_m: { nom: "Profondeur constructible depuis la rue", unite: "m", sens: "max" },
  recul_limites_m: { nom: "Recul par rapport aux voisins", unite: "m", sens: "min" },
  distance_batiments_m: { nom: "Distance entre deux bâtiments", unite: "m", sens: "min" },
  espaces_verts_min_pct: { nom: "Espaces verts minimum", unite: "%", sens: "min" },
  stationnement_par_logement: { nom: "Places de parking par logement", unite: "", sens: "min" },
  m2_par_place_activite: { nom: "Surface d'activité pour une place de parking", unite: "m²", sens: "max" },
} as const;
export type Mesure = keyof typeof MESURES;

export interface Regle { theme: string; regle: string; article: string | null; page: number | null; citation: string | null; mesure: Mesure | null; valeur: number | null; /** La citation a été retrouvée mot pour mot dans le règlement. */ verifiee: boolean }
/** Valeur retenue pour une règle chiffrée : lue dans le règlement, supposée faute de texte, ou sans limite écrite. */
export type Origine = "reglement" | "hypothese" | "libre";
export type Regles = Record<Mesure, { valeur: number | null; origine: Origine }>;

export type TypeProjet = "maisons" | "collectif" | "mixte" | "activite" | "equipement";
export interface Idee { nom: string; idee: string; type: TypeProjet; niveaux: number; part_emprise_pct: number; taille_logement_m2: number; part_activite_pct: number; atouts: string[]; limites: string[] }

export interface Scenario extends Idee {
  batiments: { contour: Pt[]; surface: number }[];
  parkings: Pt[][];
  hauteur: number;
  emprise: number; empriseGardee: number; sdp: number; shab: number; surfaceActivite: number; logements: number;
  placesRequises: number; placesSol: number; vert: number; vertPct: number;
  /** Valeur indicative des logements au prix médian des ventes voisines. */
  valeurVente: number | null;
  alertes: string[];
}

export interface Donnees {
  adresse: string | null; commune: string | null; insee: string; centre: Pt;
  zones: { libelle: string; nom: string | null; type: string | null; part: number }[];
  rnu: boolean;
  prescriptions: string[]; servitudes: string[]; risques: { label: string; niveau: string | null; detail: string | null }[];
  /** Sources qui n'ont pas répondu : à vérifier à la main (absent des études faites avant cet ajout). */
  manque?: string[];
  pente: { min: number; max: number } | null;
  bati: { annee: number | null; niveaux: number | null; logements: number | null; surface: number | null; usage: string | null }[];
  prix: { type: string; median: number; n: number }[];
  permis: { date: string | null; logements: number | null; distance: number }[];
  reglement: { nom: string; url: string | null; pages: number; lues: number; source: "officiel" | "fourni" } | null;
  terrain: Terrain;
}

export interface Resultat {
  constructible: "oui" | "sous_conditions" | "non" | "inconnu";
  avis: string;
  regles: Regle[];
  retenues: Regles;
  contraintes: { sujet: string; effet: string; importance: "forte" | "moyenne" | "faible" }[];
  scenarios: Scenario[];
  a_verifier: { point: string; aupres_de: string }[];
}

export type Statut = "en_cours" | "termine" | "erreur";
export interface FaisabiliteResume { id: string; titre: string; programme: Programme; statut: Statut; etape: string | null; erreur: string | null; creeLe: number }
export interface Faisabilite extends FaisabiliteResume { souhaits: string; demolir: boolean; donnees: Donnees | null; resultat: Resultat | null }
