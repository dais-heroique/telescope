import type { ExpressionSpecification, GeoJSONSource, Map as MlMap, VectorTileSource } from "maplibre-gl";
import { COPRO_COLOR, DATA_ZOOM, DPE_COLORS, OWNER_COLORS, PARCEL_ZOOM, PERMIS_COLOR, PLU_COLORS, PRIX_BINS, SCORE_BINS, type ThemeId } from "@/config/layers";
import type { Basemap } from "@/lib/store";
import { TILE_SCHEME } from "./tile-protocol";
import { BASE_LABELS, BASE_UNDER } from "./styles";

/** Sous-ensemble de l'état UI nécessaire à la carte (évite un import circulaire avec le store). */
export interface MapUiState {
  basemap: Basemap;
  layers: Record<string, boolean>;
  selected: { idu: string } | null;
  theme: ThemeId;
  filters: Record<string, unknown>;
  resultOpacity: number;
}

const SOURCES = ["parcelles", "bati", "dvf", "plu", "permis", "copros", "mosaique", "hta-aerien", "hta-souterrain", "bt-aerien", "bt-souterrain", "postes-htabt"] as const;
type Src = (typeof SOURCES)[number];

/** Sources filtrées par la sélection de l'utilisateur (les autres ne dépendent pas des filtres). */
const FILTERED: Src[] = ["parcelles", "mosaique", "dvf", "permis", "copros"];

/** Couches lues à la demande sur le réseau Enedis (tuiles de 16 au plus). */
const REMOTE_SRC: Src[] = ["hta-aerien", "hta-souterrain", "bt-aerien", "bt-souterrain", "postes-htabt"];

/** Couches raster WMTS de la Géoplateforme IGN (zones protégées / humides, postes sources) : un calque de l'interface = un ou plusieurs rasters. */
interface RasterDef { id: string; layer: string; tms: string; style: string; min: number; max: number; group: "postes-sources" | "zones-protegees" | "zones-humides"; opacity: number }
const PATRINAT = (id: string, layer: string, group: RasterDef["group"], opacity = 0.55): RasterDef => ({ id: `r-${id}`, layer, tms: "PM_6_16", style: "normal", min: 6, max: 16, group, opacity });
const RASTERS: RasterDef[] = [
  { id: "r-postes-sources", layer: "CAPACITE.ACCUEIL.ELECTRIQUE", tms: "PM_6_16", style: "CAPACITE.ACCUEIL.ELECTRIQUE", min: 6, max: 16, group: "postes-sources", opacity: 0.9 },
  PATRINAT("sic", "Patrinat_SIC", "zones-protegees"), PATRINAT("zps", "Patrinat_ZPS", "zones-protegees"),
  PATRINAT("znieff2", "Patrinat_ZNIEFF2", "zones-protegees", 0.45), PATRINAT("znieff1", "Patrinat_ZNIEFF1", "zones-protegees"),
  PATRINAT("pn", "Patrinat_PN", "zones-protegees"), PATRINAT("pnr", "Patrinat_PNR", "zones-protegees", 0.4),
  PATRINAT("rnn", "Patrinat_RNN", "zones-protegees", 0.7), PATRINAT("rnr", "Patrinat_RNR", "zones-protegees", 0.7), PATRINAT("apb", "Patrinat_APB", "zones-protegees", 0.7),
  { id: "r-clc-waw", layer: "LANDCOVER.HR.WAW.CLC15", tms: "PM_0_13", style: "CORINE Land Cover - HR - zones humides et surfaces en eaux permanentes", min: 5, max: 13, group: "zones-humides", opacity: 0.7 },
  PATRINAT("bcae", "TOURBIERES_ZONES-HUMIDES.BCAE", "zones-humides", 0.7), PATRINAT("ramsar", "Patrinat_RAMSAR", "zones-humides", 0.7),
];

const wmtsUrl = (r: RasterDef) =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${encodeURIComponent(r.layer)}&STYLE=${encodeURIComponent(r.style)}&FORMAT=image/png&TILEMATRIXSET=${r.tms}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`;

let cle = "";
/** Clé des tuiles : identifie les départements ouverts à la personne (voir cleTuiles côté serveur). */
export const setCleTuiles = (k: string) => void (cle = k);

function tileUrl(layer: Src, f: string) {
  return `${TILE_SCHEME}://api/tiles/${layer}/{z}/{x}/{y}.pbf?gz=1&k=${cle}${FILTERED.includes(layer) && f ? `&f=${f}` : ""}`;
}

const isNum = (k: string): ExpressionSpecification => ["==", ["typeof", ["get", k]], "number"];
const CLEAR = "rgba(0,0,0,0)";
const bins = (key: string, list: { from: number; color: string }[]): ExpressionSpecification =>
  ["case", isNum(key), ["step", ["get", key], list[0]!.color, ...list.slice(1).flatMap((b) => [b.from, b.color])], CLEAR] as unknown as ExpressionSpecification;

/** Couleur d'une parcelle selon le thème. */
const PARCEL_FILL: Record<ThemeId, ExpressionSpecification | string> = {
  prix: bins("pm2", PRIX_BINS),
  score: bins("s", SCORE_BINS),
  dpe: ["match", ["get", "dpe"], ...Object.entries(DPE_COLORS).flat(), CLEAR] as unknown as ExpressionSpecification,
  proprietaires: ["match", ["get", "pm"], 1, OWNER_COLORS.societe, 2, OWNER_COLORS.public, CLEAR],
  aucun: CLEAR,
};

/** Couleur d'un hexagone (valeur médiane ou moyenne du secteur). */
const HEX_FILL: Record<ThemeId, ExpressionSpecification | string> = {
  prix: bins("p", PRIX_BINS),
  score: bins("s", SCORE_BINS),
  dpe: ["match", ["get", "d"], ...Object.values(DPE_COLORS).flatMap((c, i) => [i + 1, c]), CLEAR] as unknown as ExpressionSpecification,
  proprietaires: ["case", [">=", ["get", "soc"], ["get", "pub"]], OWNER_COLORS.societe, OWNER_COLORS.public],
  aucun: CLEAR,
};
/** Résultats des filtres : plus il y a de biens dans le secteur, plus la teinte est soutenue. */
const HEX_COUNT: ExpressionSpecification = ["step", ["get", "n"], "#b4ecca", 3, "#66d79a", 10, "#1fb673", 40, "#0c8250", 150, "#075236"];


/** Limites de zones : discrètes de loin (sinon elles couvrent la carte), nettes de près. */
const PLU_LINE = (k: number): ExpressionSpecification => ["interpolate", ["linear"], ["zoom"], DATA_ZOOM, 0.15 * k, 12, 0.4 * k, 14, 0.95 * k];

export function addConforvaLayers(map: MlMap, filters: string) {
  // ── Sources de données (tuiles fabriquées par le serveur) ──
  for (const s of SOURCES) {
    const remote = REMOTE_SRC.includes(s);
    map.addSource(`v-${s}`, {
      type: "vector", tiles: [tileUrl(s, filters)], minzoom: 0, maxzoom: remote ? 16 : 17,
      promoteId: s === "parcelles" ? { parcelles: "idu" } : s === "plu" ? { plu: "id" } : undefined,
      ...(remote ? { attribution: "Enedis (Licence Ouverte)" } : {}),
    });
  }

  // ── Rasters IGN (sous toutes les couches de données) ──
  for (const r of RASTERS) {
    map.addSource(r.id, { type: "raster", tiles: [wmtsUrl(r)], tileSize: 256, minzoom: r.min, maxzoom: r.max, attribution: "IGN · INPN · Copernicus" });
    map.addLayer({ id: r.id, type: "raster", source: r.id, layout: { visibility: "none" }, paint: { "raster-opacity": r.opacity } });
  }

  // ── Zone de sélection dessinée + brouillon de dessin ──
  map.addSource("zone", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  map.addSource("draft", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  map.addSource("sectors", { type: "geojson", data: { type: "FeatureCollection", features: [] } });

  // ── Zonage PLU (sous les parcelles) ──
  // Zonage PLU : remplissage + limites colorés selon le type (U / AU / A / N), mise en surbrillance au survol
  const pluClass = (u: string, au: string, a: string, n: string): ExpressionSpecification => [
    "case", ["==", ["get", "t"], "U"], u, ["==", ["slice", ["get", "t"], 0, 2], "AU"], au, ["==", ["slice", ["get", "t"], 0, 1], "A"], a, n,
  ];
  const hovered: ExpressionSpecification = ["boolean", ["feature-state", "hover"], false];
  map.addLayer({
    id: "plu-fill", type: "fill", source: "v-plu", "source-layer": "plu", minzoom: DATA_ZOOM, layout: { visibility: "none" },
    paint: { "fill-color": pluClass(PLU_COLORS.U, PLU_COLORS.AU, PLU_COLORS.A, PLU_COLORS.N), "fill-opacity": ["case", hovered, 0.6, 0.34] },
  });
  map.addLayer({
    id: "plu-line", type: "line", source: "v-plu", "source-layer": "plu", minzoom: DATA_ZOOM, layout: { visibility: "none", "line-join": "round" },
    paint: {
      "line-color": pluClass("#a01522", "#b83a72", "#a17f0a", "#2f6d1f"),
      "line-opacity": PLU_LINE(1),
      "line-width": ["interpolate", ["linear"], ["zoom"], DATA_ZOOM, ["case", hovered, 1.6, 0.3], 13, ["case", hovered, 2.6, 1], 18, ["case", hovered, 5, 2.4]],
    },
  });
  // ── Bâtiments importés (couleur = année de construction) ──
  map.addLayer({
    id: "bati-fill", type: "fill", source: "v-bati", "source-layer": "bati", minzoom: 15, layout: { visibility: "none" },
    paint: {
      "fill-color": ["interpolate", ["linear"], ["coalesce", ["get", "an"], 1970], 1900, "#4b3f8f", 1950, "#9a94cf", 1975, "#8ecae6", 2005, "#219ebc", 2025, "#126782"],
      "fill-opacity": 0.7,
    },
  });

  // ── Vue large : mosaïque par secteur (couleur du thème, ou nombre de biens trouvés si des filtres sont actifs) ──
  map.addLayer({ id: "mosaique-fill", type: "fill", source: "v-mosaique", "source-layer": "mosaique", minzoom: DATA_ZOOM, maxzoom: PARCEL_ZOOM, paint: { "fill-color": CLEAR, "fill-opacity": 0.6, "fill-antialias": false } });

  // ── Vue rapprochée : parcelles colorées selon le thème, ou surlignées si elles correspondent aux filtres ──
  map.addLayer({ id: "vparcelles-fill", type: "fill", source: "v-parcelles", "source-layer": "parcelles", minzoom: PARCEL_ZOOM, paint: { "fill-color": CLEAR, "fill-opacity": 0.62 } });
  map.addLayer({ id: "filter-hl-line", type: "line", source: "v-parcelles", "source-layer": "parcelles", minzoom: PARCEL_ZOOM, layout: { visibility: "none" }, paint: { "line-color": "#075236", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.8, 19, 2.5] } });

  // ── Parcellaire IGN (couverture France entière) : traits, survol, sélection, numéros ──
  map.addLayer({
    id: "parcelles-fill", type: "fill", source: "pci", "source-layer": "parcelle", minzoom: 14,
    paint: {
      "fill-color": "#0c8250",
      "fill-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 0.3, 0],
    },
  });
  map.addLayer({
    id: "parcelles-line", type: "line", source: "pci", "source-layer": "parcelle", minzoom: 14,
    paint: { "line-color": "#5b6678", "line-opacity": 0.55, "line-width": ["interpolate", ["linear"], ["zoom"], 14, 0.3, 19, 1.2] },
  });
  map.addLayer({ id: "batiments-fill", type: "fill", source: "pci", "source-layer": "batiment", minzoom: 16, layout: { visibility: "none" }, paint: { "fill-color": "#6b7a90", "fill-opacity": 0.55 } });
  // Parcelle choisie : trait vif bordé de sombre, lisible sur le plan, la photo aérienne et toutes les couleurs de thème
  map.addLayer({ id: "parcelle-selected-bord", type: "line", source: "pci", "source-layer": "parcelle", filter: ["==", ["get", "idu"], ""], layout: { "line-join": "round" }, paint: { "line-color": "#0a2a1f", "line-width": 7 } });
  map.addLayer({ id: "parcelle-selected", type: "line", source: "pci", "source-layer": "parcelle", filter: ["==", ["get", "idu"], ""], layout: { "line-join": "round" }, paint: { "line-color": "#c5f04a", "line-width": 3 } });
  map.addLayer({
    id: "parcelles-label", type: "symbol", source: "pci", "source-layer": "parcelle", minzoom: 18,
    layout: { "text-field": ["get", "numero"], "text-size": 11, "text-font": ["Source Sans Pro Regular"] },
    paint: { "text-color": "#0f3d2e", "text-halo-color": "#ffffff", "text-halo-width": 1.2 },
  });

  // Nombre de biens par secteur : sous les noms de lieux, qui restent prioritaires
  map.addLayer({
    id: "mosaique-nb", type: "symbol", source: "v-mosaique", "source-layer": "mosaique-nb", minzoom: DATA_ZOOM, maxzoom: PARCEL_ZOOM,
    layout: { visibility: "none", "text-field": ["to-string", ["get", "n"]], "text-size": 11, "text-font": ["Source Sans Pro Bold"], "text-padding": 0, "symbol-sort-key": ["-", 0, ["get", "n"]] },
    paint: { "text-color": ["step", ["get", "n"], "#063b27", 10, "#ffffff"], "text-halo-color": ["step", ["get", "n"], "#ffffff", 10, "#075236"], "text-halo-width": 1 },
  });

  // ── Noms de rues, communes et lieux : au-dessus des couleurs, pour toujours se repérer ──
  for (const l of BASE_LABELS) map.addLayer(l);
  map.addLayer({
    id: "plu-label", type: "symbol", source: "v-plu", "source-layer": "plu", minzoom: 14, layout: { visibility: "none", "text-field": ["get", "l"], "text-size": 11, "text-font": ["Source Sans Pro Regular"] },
    paint: { "text-color": "#0d1626", "text-halo-color": "#fff", "text-halo-width": 1.2 },
  });

  const circle = (id: string, src: Src, color: ExpressionSpecification | string, minzoom: number, radius: number) =>
    map.addLayer({
      id, type: "circle", source: `v-${src}`, "source-layer": src, minzoom, layout: { visibility: "none" },
      paint: {
        "circle-color": color,
        "circle-radius": ["interpolate", ["linear"], ["zoom"], minzoom, radius * 0.6, 18, radius * 1.8],
        "circle-stroke-color": "#ffffff", "circle-stroke-width": 1, "circle-opacity": 0.9,
      },
    });
  map.addLayer({ id: "sectors-fill", type: "fill", source: "sectors", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.1 } });
  map.addLayer({ id: "sectors-line", type: "line", source: "sectors", paint: { "line-color": ["get", "color"], "line-width": 2, "line-dasharray": [4, 2] } });
  map.addLayer({ id: "sectors-label", type: "symbol", source: "sectors", layout: { "text-field": ["get", "label"], "text-size": 12, "text-font": ["Source Sans Pro Regular"] }, paint: { "text-color": "#0d1626", "text-halo-color": "#fff", "text-halo-width": 1.5 } });
  map.addLayer({ id: "zone-fill", type: "fill", source: "zone", paint: { "fill-color": "#0c8250", "fill-opacity": 0.12 } });
  map.addLayer({ id: "zone-line", type: "line", source: "zone", paint: { "line-color": "#0c8250", "line-width": 3, "line-dasharray": [2, 1] } });
  map.addLayer({ id: "draft-fill", type: "fill", source: "draft", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#3a86ff", "fill-opacity": 0.12 } });
  map.addLayer({ id: "draft-line", type: "line", source: "draft", paint: { "line-color": "#3a86ff", "line-width": 2.5 } });
  map.addLayer({ id: "draft-pts", type: "circle", source: "draft", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 5, "circle-color": "#fff", "circle-stroke-color": "#3a86ff", "circle-stroke-width": 2 } });
  // Ventes, permis, copropriétés : un rond numéroté par secteur de loin, un repère discret par objet de près
  const grouped = (id: string, src: Src, color: string) => {
    circle(`${id}-circles`, src, color, PARCEL_ZOOM, 4);
    map.setFilter(`${id}-circles`, ["!", ["has", "nb"]]);
    map.addLayer({
      id: `${id}-groups`, type: "circle", source: `v-${src}`, "source-layer": src, minzoom: DATA_ZOOM, maxzoom: 15, filter: ["has", "nb"], layout: { visibility: "none" },
      paint: { "circle-color": "#ffffff", "circle-stroke-color": color, "circle-stroke-width": 2.5, "circle-radius": ["step", ["get", "nb"], 9, 10, 11, 100, 14, 1000, 17] },
    });
    map.addLayer({
      id: `${id}-count`, type: "symbol", source: `v-${src}`, "source-layer": src, minzoom: DATA_ZOOM, maxzoom: 15, filter: ["has", "nb"],
      layout: { visibility: "none", "text-field": ["to-string", ["get", "nb"]], "text-size": 11, "text-font": ["Source Sans Pro Bold"], "text-allow-overlap": true },
      paint: { "text-color": color },
    });
  };
  grouped("dvf", "dvf", "#1f6f95");
  grouped("permis", "permis", PERMIS_COLOR);
  grouped("copros", "copros", COPRO_COLOR);

  // ── Réseau électrique (Enedis) : lignes aériennes pleines, souterraines pointillées, postes en points ──
  const line = (id: string, src: Src, color: string, minzoom: number, w0: number, w1: number, dash?: number[]) =>
    map.addLayer({
      id, type: "line", source: `v-${src}`, "source-layer": src, minzoom, layout: { visibility: "none", "line-cap": "round" },
      paint: { "line-color": color, "line-width": ["interpolate", ["linear"], ["zoom"], minzoom, w0, 19, w1], ...(dash ? { "line-dasharray": dash } : {}) },
    });
  line("hta-aerien-line", "hta-aerien", "#dc2626", 12, 1, 3.2);
  line("hta-souterrain-line", "hta-souterrain", "#2563eb", 12, 1, 3.2, [3, 2]);
  line("bt-aerien-line", "bt-aerien", "#d97706", 15, 1, 2.4);
  line("bt-souterrain-line", "bt-souterrain", "#0ea5e9", 15, 1, 2.4, [2, 2]);
  circle("postes-htabt-circles", "postes-htabt", "#0f766e", 13, 3.5);
}

/** Recharge les tuiles des sources filtrées quand les filtres changent. */
export function setConforvaTiles(map: MlMap, filters: string) {
  for (const s of FILTERED) {
    const src = map.getSource(`v-${s}`) as VectorTileSource | undefined;
    src?.setTiles([tileUrl(s, filters)]);
  }
}

/** Opacité de base des couches de résultats ; le curseur « Opacité des résultats » les multiplie. */
const RESULT_OPACITY: [id: string, prop: string, base: number][] = [
  ["mosaique-nb", "text-opacity", 1],
  ["vparcelles-fill", "fill-opacity", 0.62],
  ["filter-hl-line", "line-opacity", 1],
  ["bati-fill", "fill-opacity", 0.7],
  ...["dvf", "permis", "copros"].flatMap((id): [string, string, number][] => [
    [`${id}-circles`, "circle-opacity", 0.9], [`${id}-circles`, "circle-stroke-opacity", 1], [`${id}-groups`, "circle-opacity", 0.95], [`${id}-groups`, "circle-stroke-opacity", 1], [`${id}-count`, "text-opacity", 1],
  ]),
  ["postes-htabt-circles", "circle-opacity", 0.9],
  ["postes-htabt-circles", "circle-stroke-opacity", 1],
  ["hta-aerien-line", "line-opacity", 1],
  ["hta-souterrain-line", "line-opacity", 1],
  ["bt-aerien-line", "line-opacity", 1],
  ["bt-souterrain-line", "line-opacity", 1],
  ...RASTERS.map((r): [string, string, number] => [r.id, "raster-opacity", r.opacity]),
];

function applyResultOpacity(map: MlMap, k: number) {
  for (const [id, prop, base] of RESULT_OPACITY) if (map.getLayer(id)) map.setPaintProperty(id, prop, base * k);
  const hov: ExpressionSpecification = ["boolean", ["feature-state", "hover"], false];
  if (map.getLayer("plu-fill")) map.setPaintProperty("plu-fill", "fill-opacity", ["case", hov, 0.6 * k, 0.34 * k]);
  if (map.getLayer("plu-line")) map.setPaintProperty("plu-line", "line-opacity", PLU_LINE(k));
}

export function syncConforvaLayers(map: MlMap, st: MapUiState) {
  const vis = (id: string, on: boolean) => map.getLayer(id) && map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
  const on = (id: string) => Boolean(st.layers[id]);

  // Fonds
  for (const l of BASE_UNDER) vis(l.id, st.basemap === "plan");
  vis("basemap-satellite", st.basemap === "satellite");

  // Parcellaire IGN
  const parcels = st.layers["parcelles"] !== false;
  vis("parcelles-fill", parcels);
  vis("parcelles-line", parcels);
  vis("parcelles-label", parcels);
  vis("batiments-fill", on("batiments") || st.basemap === "cadastre");
  if (map.getLayer("parcelles-line")) map.setPaintProperty("parcelles-line", "line-opacity", st.basemap === "cadastre" ? 0.9 : 0.55);

  // Filtres actifs : seuls les biens trouvés sont dessinés (tuiles filtrées par le serveur), en vert ; sinon la couleur du thème
  const filtersActive = Object.keys(st.filters).length > 0;
  const colored = filtersActive || st.theme !== "aucun";
  vis("mosaique-fill", colored);
  vis("mosaique-nb", filtersActive);
  vis("vparcelles-fill", colored);
  vis("filter-hl-line", filtersActive);
  if (map.getLayer("mosaique-fill")) {
    const k = st.resultOpacity ?? 1;
    map.setPaintProperty("mosaique-fill", "fill-color", filtersActive ? HEX_COUNT : HEX_FILL[st.theme]);
    // propriétaires : l'intensité dit la part de biens détenus par des sociétés ou des organismes publics
    map.setPaintProperty("mosaique-fill", "fill-opacity", !filtersActive && st.theme === "proprietaires"
      ? ["interpolate", ["linear"], ["max", ["get", "soc"], ["get", "pub"]], 3, 0, 10, 0.3 * k, 40, 0.75 * k]
      : (filtersActive ? 0.8 : 0.6) * k);
  }
  if (map.getLayer("vparcelles-fill")) map.setPaintProperty("vparcelles-fill", "fill-color", filtersActive ? "#1fb673" : PARCEL_FILL[st.theme]);

  // Calques importés
  vis("plu-fill", on("plu"));
  vis("plu-line", on("plu"));
  vis("plu-label", on("plu"));
  vis("bati-fill", on("batiments"));
  for (const id of ["dvf", "permis", "copros"]) for (const part of ["circles", "groups", "count"]) vis(`${id}-${part}`, on(id));

  // Réseau électrique, zones protégées / humides
  vis("postes-htabt-circles", on("postes-htabt"));
  vis("hta-aerien-line", on("reseau-aerien"));
  vis("bt-aerien-line", on("reseau-aerien"));
  vis("hta-souterrain-line", on("reseau-souterrain"));
  vis("bt-souterrain-line", on("reseau-souterrain"));
  for (const r of RASTERS) vis(r.id, on(r.group));

  applyResultOpacity(map, st.resultOpacity ?? 1);

  // Parcelle sélectionnée
  for (const id of ["parcelle-selected-bord", "parcelle-selected"]) if (map.getLayer(id)) map.setFilter(id, ["==", ["get", "idu"], st.selected?.idu ?? ""]);
}

export function setGeoJson(map: MlMap, source: "zone" | "draft" | "sectors", fc: GeoJSON.FeatureCollection) {
  (map.getSource(source) as GeoJSONSource | undefined)?.setData(fc);
}

/** Grise la carte hors des départements ouverts (contours simplifiés : le serveur reste juge à la limite). */
export async function addMasque(map: MlMap, deps: string[]) {
  const fc = (await (await fetch("/departements.geojson")).json()) as GeoJSON.FeatureCollection<GeoJSON.MultiPolygon, { code: string }>;
  if (!map.getStyle()) return; // carte fermée entre-temps
  const ouverts = fc.features.filter((f) => deps.includes(f.properties.code));
  // Les autres départements sont grisés un par un : un seul grand polygone troué se dessine mal quand deux trous se touchent
  map.addSource("masque", { type: "geojson", data: { type: "FeatureCollection", features: fc.features.filter((f) => !deps.includes(f.properties.code)) } });
  map.addSource("limites", { type: "geojson", data: { type: "FeatureCollection", features: ouverts } });
  map.addLayer({ id: "masque", type: "fill", source: "masque", paint: { "fill-color": "#0c1b14", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 5, 0.32, 14, 0.2], "fill-antialias": false } });
  map.addLayer({ id: "limites", type: "line", source: "limites", paint: { "line-color": "#0c8250", "line-width": 2 } });
}
