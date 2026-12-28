/**
 * Les offres, de la moins à la plus complète : chacune contient les précédentes. Les fonctions listées ici sont celles réellement
 * vérifiées par le serveur (voir `route({ plan })` et `garde()`). Le tarif Stripe est créé à partir de `prix` s'il n'existe pas encore.
 */
export const PLANS = ["essentiel", "avance", "pro", "ultime"] as const;
export type Plan = (typeof PLANS)[number];

/** Essai gratuit, une fois par compte, sur l'offre choisie. La carte est demandée au départ ; premier paiement à la fin de l'essai. */
export const ESSAI_JOURS = 7;
/** Études de faisabilité comprises par mois civil dans l'offre Ultime. */
export const FAISABILITES_PAR_MOIS = 30;
/** Chaque étude a un coût réel (API Claude) : l'essai gratuit en comprend quelques-unes. */
export const FAISABILITES_ESSAI = 3;
/** Un département choisi ne peut être remplacé qu'après ce délai. */
export const CHANGEMENT_JOURS = 30;

/** `departements` : nombre de départements au choix, `null` pour toute la France. */
export interface Offre { id: Plan; nom: string; prix: number; departements: number | null; pour: string; contenu: string[] }

export const OFFRES: Offre[] = [
  {
    id: "essentiel", nom: "Essentiel", prix: 79, departements: 1, pour: "Pour prospecter sur un département.",
    contenu: ["1 département au choix", "Carte et filtres de recherche", "Fiche détaillée de chaque parcelle", "CRM\u00a0: biens, contacts et relances"],
  },
  {
    id: "avance", nom: "Avancé", prix: 149, departements: 5, pour: "Pour contacter les propriétaires et exporter vos listes.",
    contenu: ["5 départements au choix", "Toutes les fonctions d'Essentiel", "Courriers aux propriétaires en PDF", "Études de marché par commune ou par zone, en PDF", "Export Excel et CSV, jusqu'à 100\u00a0000\u00a0lignes"],
  },
  {
    id: "pro", nom: "Pro", prix: 299, departements: null, pour: "Pour travailler sur toute la France avec Claude.",
    contenu: ["Toute la France, outre-mer compris", "Toutes les fonctions d'Avancé", "Connexion à votre compte Claude", "Regroupement de parcelles voisines"],
  },
  {
    id: "ultime", nom: "Ultime", prix: 799, departements: null, pour: "Pour étudier la constructibilité des terrains.",
    contenu: ["Toutes les fonctions de Pro", `${FAISABILITES_PAR_MOIS} études de faisabilité par mois (${FAISABILITES_ESSAI} pendant l'essai)`, "Règles du PLU applicables, avec la page du règlement", "Jusqu'à 3 projets comparés\u00a0: plan de masse, volumes, surfaces, logements, stationnement", "Rapport complet en PDF"],
  },
];

export const offre = (p: Plan) => OFFRES.find((o) => o.id === p)!;
export const isPlan = (v: unknown): v is Plan => PLANS.includes(v as Plan);

/** L'offre `plan` donne-t-elle accès à ce qui demande `min` ? */
export const couvre = (plan: Plan | null | undefined, min: Plan) => Boolean(plan) && PLANS.indexOf(plan!) >= PLANS.indexOf(min);
