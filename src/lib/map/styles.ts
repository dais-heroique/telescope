import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import clair from "@/config/basemap/clair.json";

/**
 * Fond « plan » : tuiles vectorielles PLAN IGN redessinées sur fond blanc (src/config/basemap/clair.json, produit par scripts/basemap/build.mjs).
 * `under` se place sous les données, `labels` (rues, communes, lieux) au-dessus des couleurs pour rester lisible.
 */
export const BASE_UNDER = clair.under as unknown as LayerSpecification[];
export const BASE_LABELS = clair.labels as unknown as LayerSpecification[];

/**
 * Fonds et sources IGN Géoplateforme (vérifiés, cf. docs/sources.md).
 * - Orthophotos : WMTS (tuiles raster, grille PM = Web Mercator, TILEROW = y XYZ)
 * - Parcellaire : tuiles vectorielles PCI (couches parcelle / batiment / feuille / commune)
 */
const WMTS = "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&STYLE=normal&TILEMATRIXSET=PM";
const wmts = (layer: string, format: "image/jpeg") =>
  `${WMTS}&LAYER=${layer}&FORMAT=${format}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`;

export const PCI_TILES = "https://data.geopf.fr/tms/1.0.0/PCI/{z}/{x}/{y}.pbf";

export const ATTRIBUTION =
  '© <a href="https://geoservices.ign.fr" target="_blank" rel="noreferrer">IGN</a> · Cadastre © <a href="https://www.etalab.gouv.fr/licence-ouverte-open-licence/" target="_blank" rel="noreferrer">Licence Ouverte Etalab</a>';

export function baseStyle(): StyleSpecification {
  return {
    version: 8,
    name: "conforva",
    glyphs: "https://data.geopf.fr/annexes/ressources/vectorTiles/fonts/{fontstack}/{range}.pbf",
    sources: {
      ign: { type: "vector", tiles: ["https://data.geopf.fr/tms/1.0.0/PLAN.IGN/{z}/{x}/{y}.pbf"], maxzoom: 18, attribution: ATTRIBUTION },
      ortho: {
        type: "raster",
        tiles: [wmts("ORTHOIMAGERY.ORTHOPHOTOS", "image/jpeg")],
        tileSize: 256,
        maxzoom: 19,
        attribution: ATTRIBUTION,
      },
      pci: {
        type: "vector",
        tiles: [PCI_TILES],
        minzoom: 12,
        maxzoom: 19,
        promoteId: { parcelle: "idu" },
        attribution: ATTRIBUTION,
      },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": "#ffffff" } },
      ...BASE_UNDER,
      { id: "basemap-satellite", type: "raster", source: "ortho", layout: { visibility: "none" } },
    ],
  };
}
