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
    id: "essentiel", nom: "Essentiel", prix: 79, departements: 1, pour: "Pour travailler dans votre département.",
    contenu: ["1 département, celui de votre choix", "La carte avec tous les filtres", "La fiche complète de chaque parcelle", "Le suivi des biens, des contacts et des relances"],
  },
  {
    id: "avance", nom: "Avancé", prix: 149, departements: 5, pour: "Pour contacter les propriétaires et travailler en volume.",
    contenu: ["5 départements, ceux de votre choix", "Tout ce que contient Essentiel", "Les courriers aux propriétaires, en PDF", "Les études de marché par commune ou par zone, en PDF", "L'export Excel et CSV, jusqu'à 100\u00a0000\u00a0lignes"],
  },
  {
    id: "pro", nom: "Pro", prix: 299, departements: null, pour: "Pour laisser Claude chercher à votre place.",
    contenu: ["Toute la France, outre-mer compris", "Tout ce que contient Avancé", "Claude connecté à vos données\u00a0: posez vos questions, il cherche", "Le regroupement de parcelles voisines, pour monter un projet"],
  },
  {
    id: "ultime", nom: "Ultime", prix: 799, departements: null, pour: "Pour savoir ce que vous pouvez construire.",
    contenu: ["Tout ce que contient Pro", `${FAISABILITES_PAR_MOIS} études de faisabilité par mois (${FAISABILITES_ESSAI} pendant l'essai)`, "Les règles du PLU lues pour vous, avec la page d'où elles viennent", "Plusieurs scénarios comparés\u00a0: plan de masse, volumes, surfaces, logements, parking", "Le rapport complet en PDF"],
  },
];

export const offre = (p: Plan) => OFFRES.find((o) => o.id === p)!;
export const isPlan = (v: unknown): v is Plan => PLANS.includes(v as Plan);

/** L'offre `plan` donne-t-elle accès à ce qui demande `min` ? */
export const couvre = (plan: Plan | null | undefined, min: Plan) => Boolean(plan) && PLANS.indexOf(plan!) >= PLANS.indexOf(min);
