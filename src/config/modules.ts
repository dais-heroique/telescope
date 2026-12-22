import type { Filters } from "@/lib/filters";
import type { ThemeId } from "./layers";

export type ModuleId = "habitation" | "marchands" | "promoteurs" | "entreprise";

export interface ReadySearch { label: string; hint: string; filters: Filters }
export interface ModuleConfig {
  id: ModuleId;
  label: string;
  short: string;
  description: string;
  /** Couleur de la carte et calques affichés quand on choisit ce métier. */
  theme: ThemeId;
  defaultLayers: string[];
  /** Recherches toutes prêtes proposées en haut des filtres. */
  ready: ReadySearch[];
}

const HOME: Filters["usages"] = ["Résidentiel individuel", "Résidentiel collectif"];

export const MODULES: Record<ModuleId, ModuleConfig> = {
  habitation: {
    id: "habitation",
    label: "Habitation",
    short: "Agents & mandataires",
    description: "Prix, ventes et propriétaires susceptibles de vendre.",
    theme: "prix",
    defaultLayers: ["parcelles"],
    ready: [
      { label: "Bientôt en vente ?", hint: "Logements avec une forte probabilité de vente", filters: { usages: HOME, scoreMin: 60 } },
      { label: "Pas vendus depuis 5 ans", hint: "Maisons sans vente enregistrée", filters: { usages: ["Résidentiel individuel"], sansVente: true } },
      { label: "Logements énergivores", hint: "Étiquette F ou G", filters: { flags: ["passoire"] } },
      { label: "Maisons avec grand terrain", hint: "Au moins 1 000 m² de terrain", filters: { usages: ["Résidentiel individuel"], surfParcelle: [1000, null] } },
    ],
  },
  marchands: {
    id: "marchands",
    label: "Marchands de biens",
    short: "Divisions & monopropriétés",
    description: "Terrains à diviser, immeubles entiers, biens à rénover.",
    theme: "dpe",
    defaultLayers: ["parcelles"],
    ready: [
      { label: "Terrains à diviser", hint: "Maison dont le jardin forme un lot à bâtir", filters: { flags: ["divisible"] } },
      { label: "Immeubles à un seul propriétaire", hint: "Une société, 3 logements ou plus, sans copropriété", filters: { flags: ["monopropriete"] } },
      { label: "À rénover", hint: "Étiquette énergie F ou G", filters: { flags: ["passoire"] } },
      { label: "Dents creuses", hint: "Terrain vide entouré de maisons, donnant sur rue", filters: { flags: ["dent_creuse"] } },
    ],
  },
  promoteurs: {
    id: "promoteurs",
    label: "Promoteurs",
    short: "Recherche foncière",
    description: "Terrains constructibles, regroupement de parcelles voisines.",
    theme: "aucun",
    defaultLayers: ["parcelles", "plu"],
    ready: [
      { label: "Terrains nus constructibles", hint: "Sans bâtiment, 1 000 m² ou plus", filters: { terrainNu: true, plu: ["U", "AU"], surfParcelle: [1000, null] } },
      { label: "Grands terrains peu bâtis", hint: "Constructible, 1 500 m² libres ou plus", filters: { plu: ["U", "AU"], surfLibre: [1500, null] } },
      { label: "Très grands terrains", hint: "10 000 m² ou plus en zone constructible", filters: { plu: ["U", "AU"], surfParcelle: [10000, null] } },
      { label: "Dents creuses", hint: "Terrain vide entouré de maisons, donnant sur rue", filters: { flags: ["dent_creuse"] } },
    ],
  },
  entreprise: {
    id: "entreprise",
    label: "Immobilier d'entreprise",
    short: "Bureaux, commerces, entrepôts",
    description: "Locaux professionnels, sociétés propriétaires et occupants.",
    theme: "proprietaires",
    defaultLayers: ["parcelles"],
    ready: [
      { label: "Bureaux et commerces", hint: "Usage principal du bâtiment", filters: { usages: ["Tertiaire"] } },
      { label: "Entrepôts et industrie", hint: "Usage principal du bâtiment", filters: { usages: ["Secondaire"] } },
      { label: "Locaux détenus par une société", hint: "Bureaux, commerces, entrepôts", filters: { pm: "societes", usages: ["Tertiaire", "Secondaire"] } },
      { label: "Grandes emprises d'activité", hint: "Terrain de 5 000 m² ou plus", filters: { usages: ["Tertiaire", "Secondaire"], surfParcelle: [5000, null] } },
    ],
  },
};

export const MODULE_LIST = Object.values(MODULES);
