/**
 * Les deux offres. Les fonctions listées ici sont celles réellement vérifiées par le serveur (voir `route({ plan })` et `garde()`).
 * Le montant sert aussi à retrouver le bon tarif dans Stripe : le prix affiché est donc toujours le prix payé.
 */
export type Plan = "essentiel" | "pro";

export interface Offre { id: Plan; nom: string; prix: number; pour: string; contenu: string[] }

export const OFFRES: Offre[] = [
  {
    id: "essentiel", nom: "Essentiel", prix: 79, pour: "Pour trouver des biens et contacter leurs propriétaires.",
    contenu: ["La carte de toute la France, avec tous les filtres", "La fiche complète de chaque parcelle", "Le suivi des biens, des contacts et des relances", "Les courriers aux propriétaires en PDF"],
  },
  {
    id: "pro", nom: "Pro", prix: 299, pour: "Pour aller plus vite avec Claude et travailler en volume.",
    contenu: ["Tout ce que contient Essentiel", "Claude connecté à vos données : posez vos questions, il cherche", "Les études de marché par commune ou par zone, en PDF", "L'export Excel et CSV, jusqu'à 100 000 lignes", "Le regroupement de parcelles voisines pour les promoteurs"],
  },
];

export const offre = (p: Plan) => OFFRES.find((o) => o.id === p)!;
export const isPlan = (v: unknown): v is Plan => v === "essentiel" || v === "pro";

/** L'offre `plan` donne-t-elle accès à ce qui demande `min` ? */
export const couvre = (plan: Plan | null | undefined, min: Plan) => plan === "pro" || plan === min;
