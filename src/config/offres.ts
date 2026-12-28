/**
 * Les offres, de la moins à la plus complète : chacune contient les précédentes. Les fonctions listées ici sont celles réellement
 * vérifiées par le serveur (voir `route({ plan })` et `garde()`). Le tarif Stripe est créé à partir de `prix` s'il n'existe pas encore.
 */
export const PLANS = ["essentiel", "avance", "pro"] as const;
export type Plan = (typeof PLANS)[number];

/** Essai gratuit, une fois par compte, sur l'offre choisie. La carte est demandée au départ ; premier paiement à la fin de l'essai. */
export const ESSAI_JOURS = 7;

export interface Offre { id: Plan; nom: string; prix: number; pour: string; contenu: string[] }

export const OFFRES: Offre[] = [
  {
    id: "essentiel", nom: "Essentiel", prix: 79, pour: "Pour trouver des biens et les suivre.",
    contenu: ["La carte de toute la France, avec tous les filtres", "La fiche complète de chaque parcelle", "Le suivi des biens, des contacts et des relances"],
  },
  {
    id: "avance", nom: "Avancé", prix: 149, pour: "Pour contacter les propriétaires et travailler en volume.",
    contenu: ["Tout ce que contient Essentiel", "Les courriers aux propriétaires, en PDF", "Les études de marché par commune ou par zone, en PDF", "L'export Excel et CSV, jusqu'à 100\u00a0000\u00a0lignes"],
  },
  {
    id: "pro", nom: "Pro", prix: 299, pour: "Pour laisser Claude chercher à votre place.",
    contenu: ["Tout ce que contient Avancé", "Claude connecté à vos données\u00a0: posez vos questions, il cherche", "Le regroupement de parcelles voisines, pour monter un projet"],
  },
];

export const offre = (p: Plan) => OFFRES.find((o) => o.id === p)!;
export const isPlan = (v: unknown): v is Plan => PLANS.includes(v as Plan);

/** L'offre `plan` donne-t-elle accès à ce qui demande `min` ? */
export const couvre = (plan: Plan | null | undefined, min: Plan) => Boolean(plan) && PLANS.indexOf(plan!) >= PLANS.indexOf(min);
