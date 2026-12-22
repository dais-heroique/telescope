/**
 * Nature du droit d'une personne morale sur une parcelle ou un local (fichiers DGFiP, colonne « code droit »).
 * Être inscrit au cadastre ne veut pas dire être propriétaire : gestionnaires, syndics et locataires de longue durée y figurent aussi.
 */
export type Role = "proprietaire" | "usufruitier" | "exploitant" | "gestionnaire";

const DROITS: Record<string, { role: Role; label: string }> = {
  P: { role: "proprietaire", label: "Propriétaire" },
  N: { role: "proprietaire", label: "Nu-propriétaire (l'usage appartient à un usufruitier)" },
  B: { role: "proprietaire", label: "Propriétaire du terrain, loué par bail à construction" },
  V: { role: "proprietaire", label: "Propriétaire, bien loué par bail à réhabilitation" },
  F: { role: "proprietaire", label: "Propriétaire du sol" },
  C: { role: "proprietaire", label: "Propriétaire fiduciaire" },
  X: { role: "proprietaire", label: "Propriétaire et occupant" },
  H: { role: "proprietaire", label: "Associé d'une société propriétaire" },
  U: { role: "usufruitier", label: "Usufruitier (a l'usage du bien, sans en être pleinement propriétaire)" },
  E: { role: "exploitant", label: "Locataire de très longue durée (bail emphytéotique)" },
  R: { role: "exploitant", label: "Locataire du terrain (bail à construction)" },
  W: { role: "exploitant", label: "Locataire (bail à réhabilitation)" },
  A: { role: "exploitant", label: "Locataire-attributaire" },
  O: { role: "exploitant", label: "Occupation temporaire autorisée" },
  T: { role: "exploitant", label: "Exploitant du sol (domaine congéable)" },
  D: { role: "exploitant", label: "Exploitant du sol (domaine congéable)" },
  Y: { role: "exploitant", label: "Occupant non propriétaire" },
  L: { role: "exploitant", label: "Occupant logé" },
  J: { role: "exploitant", label: "Exploitant agricole" },
  K: { role: "exploitant", label: "Créancier en possession du bien" },
  G: { role: "gestionnaire", label: "Gestionnaire (pour le compte du propriétaire)" },
  S: { role: "gestionnaire", label: "Syndic de copropriété" },
  Z: { role: "gestionnaire", label: "Gestionnaire d'un bien de l'État" },
  Q: { role: "gestionnaire", label: "Gestionnaire (taxe sur les bureaux)" },
};

export const roleOf = (code: string | null | undefined): Role => (code ? (DROITS[code]?.role ?? "gestionnaire") : "proprietaire");
export const droitLabel = (code: string | null | undefined): string => (code ? (DROITS[code]?.label ?? "Autre droit") : "Propriétaire");

/** Codes valant propriété (pleine, nue ou du sol). */
export const OWNER_CODES = Object.entries(DROITS).filter(([, d]) => d.role === "proprietaire").map(([c]) => c);

/** Rang d'un droit quand une même société en a plusieurs sur le même bien : la propriété l'emporte. */
export const droitRank = (code: string | null | undefined): number =>
  code === "P" ? 0 : { proprietaire: 1, usufruitier: 2, exploitant: 3, gestionnaire: 4 }[roleOf(code)];

/** Vrai numéro SIREN (les entités sans SIREN portent un identifiant interne DGFiP, ex. « U20848978 »). */
export const isSiren = (s: string | null | undefined): boolean => /^\d{9}$/.test(s ?? "");
