/** Ce que montre la carte : une seule façon de la colorer à la fois (thème), plus des informations superposables (calques). */
export const DPE_COLORS = { A: "#319834", B: "#33cc31", C: "#cbfc34", D: "#fbfe06", E: "#fbcc05", F: "#fc9935", G: "#fc0205" } as const;

/** Au-dessus de ce zoom : les parcelles une par une ; en dessous : la mosaïque par secteur. */
export const PARCEL_ZOOM = 13;
/** Les données apparaissent à partir de ce zoom (échelle ≈ 5 km). */
export const DATA_ZOOM = 10;

export interface LegendEntry { color: string; label: string }

export const PRIX_BINS = [
  { from: 0, color: "#c3e6d3", label: "moins de 2 500 €/m²" },
  { from: 2500, color: "#7cc7b2", label: "2 500 à 4 000" },
  { from: 4000, color: "#3b9fa8", label: "4 000 à 5 500" },
  { from: 5500, color: "#22709a", label: "5 500 à 7 500" },
  { from: 7500, color: "#263c7d", label: "7 500 à 10 000" },
  { from: 10000, color: "#3d1258", label: "plus de 10 000" },
];
/** Bornes adaptées aux valeurs réelles du score ; en vue large la couleur est la moyenne du secteur. */
export const SCORE_BINS = [
  { from: 0, color: "#fbe0e6", label: "faible" },
  { from: 30, color: "#f4a7b9", label: "modérée" },
  { from: 45, color: "#e2607f", label: "bonne" },
  { from: 60, color: "#a3154a", label: "forte" },
];
export const PERMIS_COLOR = "#0a7d60";
export const COPRO_COLOR = "#2563eb";
export const OWNER_COLORS = { societe: "#7b2cbf", public: "#64748b" };

export type ThemeId = "prix" | "score" | "dpe" | "proprietaires" | "aucun";
export interface ThemeDef { id: ThemeId; label: string; description: string; legend: LegendEntry[]; note?: string }

export const THEMES: ThemeDef[] = [
  { id: "prix", label: "Prix au m²", description: "Prix des ventes enregistrées depuis cinq ans", legend: PRIX_BINS, note: "De loin : prix médian du secteur. De près : dernière vente de chaque parcelle." },
  { id: "score", label: "Probabilité de vente", description: "Où les propriétaires vendront sans doute bientôt", legend: SCORE_BINS, note: "Estimation Conforva, à prendre comme une indication." },
  { id: "dpe", label: "Énergie (DPE)", description: "Étiquettes énergie, de A à G", legend: Object.entries(DPE_COLORS).map(([label, color]) => ({ color, label })), note: "De loin : étiquette médiane du secteur." },
  { id: "proprietaires", label: "Propriétaires", description: "Sociétés privées et organismes publics", legend: [{ color: OWNER_COLORS.societe, label: "société privée" }, { color: OWNER_COLORS.public, label: "public ou HLM" }], note: "Sans couleur : particuliers et copropriétés. De loin : plus c'est foncé, plus il y en a." },
  { id: "aucun", label: "Aucune couleur", description: "Seulement le plan", legend: [] },
];
export const themeById = (id: ThemeId) => THEMES.find((t) => t.id === id) ?? THEMES[0]!;

export interface LayerDef {
  id: string;
  label: string;
  group: "bati" | "marche" | "urbanisme" | "nature" | "reseaux";
  legend?: LegendEntry[];
  /** Précision affichée sous le calque quand il est actif. */
  hint?: string;
}

/** Couleurs des zones du PLU : celles de la symbologie nationale (urbain rouge, à urbaniser rose, agricole jaune, naturel vert). */
export const PLU_COLORS = { U: "#dc3545", AU: "#f283b0", A: "#f0cf4a", N: "#58a942" } as const;
export const PLU_LABELS = { U: "Constructible", AU: "Futur constructible", A: "Agricole", N: "Naturel" } as const;

export const LAYERS: LayerDef[] = [
  {
    id: "plu", label: "Zones du PLU", group: "urbanisme",
    hint: "Passez la souris sur une zone pour savoir ce que c'est.",
    legend: (["U", "AU", "A", "N"] as const).map((k) => ({ color: PLU_COLORS[k], label: PLU_LABELS[k] })),
  },
  { id: "permis", label: "Permis de construire récents", group: "urbanisme", legend: [{ color: PERMIS_COLOR, label: "permis (5 dernières années)" }], hint: "Le chiffre indique combien il y en a. Cliquez dessus pour vous approcher." },
  { id: "dvf", label: "Ventes, une par une", group: "marche", legend: [{ color: "#1f6f95", label: "vente enregistrée" }], hint: "Le chiffre indique combien il y en a. Cliquez dessus pour vous approcher." },
  { id: "copros", label: "Copropriétés", group: "bati", legend: [{ color: COPRO_COLOR, label: "copropriété immatriculée" }], hint: "Le chiffre indique combien il y en a. Cliquez dessus pour vous approcher." },
  { id: "batiments", label: "Âge des bâtiments", group: "bati", legend: [{ color: "#4b3f8f", label: "avant 1915" }, { color: "#9a94cf", label: "vers 1950" }, { color: "#8ecae6", label: "vers 1975" }, { color: "#219ebc", label: "après 2000" }], hint: "Visible quand on est assez près pour distinguer les bâtiments." },
  { id: "parcelles", label: "Limites des parcelles", group: "bati" },
  { id: "zones-protegees", label: "Zones protégées", group: "nature", hint: "Natura 2000, ZNIEFF, parcs, réserves naturelles et arrêtés de biotope (INPN / IGN)." },
  { id: "zones-humides", label: "Zones humides", group: "nature", hint: "Zones humides, tourbières et sites Ramsar (Copernicus, IGN, INPN)." },
  { id: "postes-sources", label: "Postes sources", group: "reseaux", hint: "Grands postes électriques et puissance encore disponible (RTE / Enedis via IGN). Hors Corse." },
  { id: "postes-htabt", label: "Postes de quartier (HTA/BT)", group: "reseaux", legend: [{ color: "#0f766e", label: "poste de distribution" }], hint: "Rapprochez-vous un peu pour les voir. Source : Enedis." },
  { id: "reseau-aerien", label: "Lignes aériennes", group: "reseaux", legend: [{ color: "#dc2626", label: "moyenne tension" }, { color: "#d97706", label: "basse tension (de près)" }], hint: "Source : Enedis." },
  { id: "reseau-souterrain", label: "Lignes souterraines", group: "reseaux", legend: [{ color: "#2563eb", label: "moyenne tension" }, { color: "#0ea5e9", label: "basse tension (de près)" }], hint: "Traits pointillés. Source : Enedis." },
];

export const LAYER_GROUPS: Record<LayerDef["group"], string> = {
  urbanisme: "Urbanisme",
  marche: "Marché",
  bati: "Terrains et bâtiments",
  nature: "Environnement",
  reseaux: "Réseau électrique",
};
