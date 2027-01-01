import { create } from "zustand";
import { MODULES, type ModuleId } from "@/config/modules";
import type { Filters } from "@/lib/filters";
import type { ThemeId } from "@/config/layers";
import type { SortKey } from "@/lib/server/search-types";

export type Basemap = "plan" | "satellite" | "cadastre";

export interface SelectedParcel {
  idu: string;
  section?: string;
  numero?: string;
  contenance?: number;
  commune?: string;
  codeInsee?: string;
}

interface FlyTarget {
  lng: number;
  lat: number;
  zoom?: number;
  nonce: number;
}

export type DrawMode = "polygon" | "circle" | "isochrone" | null;
export type LeftTab = "filtres" | "carte" | "resultats";
export interface Viewport {
  bbox: [number, number, number, number];
  zoom: number;
}

interface UiState {
  module: ModuleId;
  filters: Filters;
  /** Ce qui colore la carte. */
  theme: ThemeId;
  zone: GeoJSON.Polygon | null;
  drawMode: DrawMode;
  iso: { mode: "pedestrian" | "car"; minutes: number };
  viewport: Viewport | null;
  sort: SortKey;
  leftTab: LeftTab;
  finishNonce: number;
  /** `null` : au choix de l'écran, c'est-à-dire ouvert sur un ordinateur et fermé sur un téléphone. */
  leftOpen: boolean | null;
  sectors: { id: string; name: string; polygon: GeoJSON.Polygon; color: string; assignedTo: string | null }[];
  basemap: Basemap;
  layers: Record<string, boolean>;
  selected: SelectedParcel | null;
  flyTo: FlyTarget | null;
  paletteOpen: boolean;
  /** Opacité des couches de résultats (0.1–1) : utile pour les captures d'écran. */
  resultOpacity: number;
  setResultOpacity: (o: number) => void;
  setModule: (m: ModuleId) => void;
  setFilters: (f: Filters) => void;
  setTheme: (t: ThemeId) => void;
  setZone: (z: GeoJSON.Polygon | null) => void;
  setDrawMode: (m: DrawMode) => void;
  setIso: (i: { mode: "pedestrian" | "car"; minutes: number }) => void;
  setViewport: (v: Viewport) => void;
  setSort: (s: SortKey) => void;
  setLeftTab: (t: LeftTab) => void;
  finishDraw: () => void;
  toggleLeft: () => void;
  setSectors: (s: UiState["sectors"]) => void;
  setBasemap: (b: Basemap) => void;
  toggleLayer: (id: string) => void;
  select: (p: SelectedParcel | null) => void;
  fly: (lng: number, lat: number, zoom?: number) => void;
  setPaletteOpen: (o: boolean) => void;
}

const layersFor = (m: ModuleId) => Object.fromEntries(MODULES[m].defaultLayers.map((l) => [l, true]));

export const useUi = create<UiState>((set) => ({
  module: "habitation",
  filters: {},
  theme: MODULES.habitation.theme,
  zone: null,
  drawMode: null,
  iso: { mode: "pedestrian", minutes: 10 },
  viewport: null,
  sort: "score",
  leftTab: "filtres",
  finishNonce: 0,
  leftOpen: null,
  sectors: [],
  basemap: "plan",
  layers: layersFor("habitation"),
  selected: null,
  flyTo: null,
  paletteOpen: false,
  resultOpacity: 1,
  setResultOpacity: (o) => set({ resultOpacity: Math.min(1, Math.max(0.1, o)) }),
  setModule: (module) => set({ module, layers: layersFor(module), theme: MODULES[module].theme }),
  setFilters: (filters) => set({ filters }),
  setTheme: (theme) => set({ theme }),
  setZone: (zone) => set((s) => ({ zone, drawMode: null, leftTab: zone ? "resultats" : s.leftTab })),
  setDrawMode: (drawMode) => set({ drawMode }),
  setIso: (iso) => set({ iso }),
  setViewport: (viewport) => set({ viewport }),
  setSort: (sort) => set({ sort }),
  setLeftTab: (leftTab) => set({ leftTab }),
  finishDraw: () => set((s) => ({ finishNonce: s.finishNonce + 1 })),
  setSectors: (sectors) => set({ sectors }),
  toggleLeft: () => set((s) => ({ leftOpen: s.leftOpen === null ? matchMedia("(max-width: 767px)").matches : !s.leftOpen })),
  setBasemap: (basemap) => set({ basemap }),
  toggleLayer: (id) => set((s) => ({ layers: { ...s.layers, [id]: !s.layers[id] } })),
  select: (selected) => set({ selected }),
  // sur un téléphone, le panneau laisse voir la carte qui se déplace
  fly: (lng, lat, zoom = 17) => set((s) => ({ flyTo: { lng, lat, zoom, nonce: Date.now() }, leftOpen: s.leftOpen && null })),
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
}));
