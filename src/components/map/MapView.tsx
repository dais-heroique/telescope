"use client";

import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MlMap, MapGeoJSONFeature, MapLayerMouseEvent } from "maplibre-gl";
import { DATA_ZOOM, PARCEL_ZOOM } from "@/config/layers";
import { baseStyle } from "@/lib/map/styles";
import { loadTile, TILE_SCHEME } from "@/lib/map/tile-protocol";
import { useAcces } from "@/components/offres/contexte";
import { nomCourt } from "@/lib/auth/rules";
import { avis } from "@/lib/avis";
import { appel } from "@/lib/client";
import { empriseDep } from "@/lib/geo/departements";
import { addConforvaLayers, addMasque, setCleTuiles, setGeoJson, setConforvaTiles, syncConforvaLayers } from "@/lib/map/conforva-layers";
import { fmtDate, fmtPermis } from "@/lib/parcelle/format";
import { circlePolygon, haversine } from "@/lib/parcelle/geo";
import { encodeFilters } from "@/lib/filters";
import { useUi } from "@/lib/store";

maplibregl.addProtocol(TILE_SCHEME, loadTile);

const START: [number, number] = [6.1294, 45.8992]; // Annecy : vue de départ à la toute première ouverture
const VIEW_KEY = "conforva:view";

/** Dernière vue de la carte (centre + zoom), restaurée à la réouverture quand l'adresse n'en porte pas. */
function savedView(): { c: [number, number]; z: number } | null {
  try {
    const v = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "null") as { c?: [number, number]; z?: number } | null;
    if (v && Array.isArray(v.c) && v.c.length === 2 && v.c.every(Number.isFinite) && Number.isFinite(v.z)) return { c: v.c, z: v.z! };
  } catch { /* stockage indisponible */ }
  return null;
}

/** Éléments DOM construits sans innerHTML : aucune donnée de tuile n'est interprétée comme du HTML. */
function popupContent(title: string, lines: string[]): HTMLElement {
  const root = document.createElement("div");
  root.style.cssText = "font:12px/1.4 var(--font-sans, system-ui);color:#0c1b14;min-width:140px";
  const h = document.createElement("div");
  h.style.fontWeight = "600";
  h.textContent = title;
  root.appendChild(h);
  for (const l of lines) {
    const d = document.createElement("div");
    d.textContent = l;
    root.appendChild(d);
  }
  return root;
}

/** Types de zone du PLU (typezone) → libellé lisible. */
function pluTypeName(t: string): string {
  if (t.startsWith("U")) return "Constructible (zone urbaine)";
  if (t.startsWith("AU")) return "Futur constructible (zone à urbaniser)";
  if (t.startsWith("A")) return "Agricole (constructions très limitées)";
  if (t.startsWith("N")) return "Naturel (constructions très limitées)";
  return `Zone ${t}`;
}

const eur = (n: unknown) => (typeof n === "number" ? n.toLocaleString("fr-FR", { maximumFractionDigits: 0 }) + " €" : "—");

/** Résumé d'un secteur de la mosaïque, selon ce que montre la carte. */
function sectorText(p: Record<string, unknown>): { title: string; lines: string[] } {
  const { filters, theme } = useUi.getState();
  const n = Number(p.n ?? 0).toLocaleString("fr-FR");
  if (Object.keys(filters).length) return { title: `${n} bien${Number(p.n) > 1 ? "s" : ""} trouvé${Number(p.n) > 1 ? "s" : ""} ici`, lines: ["Cliquez pour les voir un par un"] };
  const none = "Pas assez de données dans ce secteur";
  const title =
    theme === "prix" ? (p.p ? `Prix médian : ${eur(p.p)}/m²` : none)
    : theme === "score" ? (p.s !== undefined ? `Probabilité de vente moyenne : ${Math.round(Number(p.s))} / 100` : none)
    : theme === "dpe" ? (p.d ? `Étiquette médiane : ${"ABCDEFG"[Number(p.d) - 1]}` : none)
    : `Sociétés : ${p.soc} % · Public : ${p.pub} %`;
  return { title, lines: [theme === "dpe" && p.fg !== undefined ? `${p.fg} % de logements F ou G` : "", "Cliquez pour voir les parcelles"].filter(Boolean) };
}

/** Vue de départ : la dernière vue, si elle tombe dans les départements ouverts ; sinon le premier d'entre eux. */
function vueInitiale(deps: string[] | null): { center: [number, number]; zoom: number } {
  const [z, lat, lng] = (new URLSearchParams(location.hash.slice(1)).get("map") ?? "").split("/").map(Number);
  const lien = z && Number.isFinite(lat) && Number.isFinite(lng) ? { center: [lng!, lat!] as [number, number], zoom: z } : null;
  const vue = lien ?? ((v) => (v ? { center: v.c, zoom: v.z } : null))(savedView());
  if (!deps?.length) return vue ?? { center: START, zoom: 13 };
  const dedans = (p: [number, number]) => deps.some((d) => { const b = empriseDep(d); return b && p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3]; });
  if (vue && dedans(vue.center)) return vue;
  const b = empriseDep(deps[0]!);
  return { center: b ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : START, zoom: 8.6 };
}

export default function MapView() {
  const acces = useAcces();
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const readyRef = useRef(false);
  const filtersKey = useUi((s) => encodeFilters(s.filters));

  function sync() {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    syncConforvaLayers(map, useUi.getState());
  }

  // ── Initialisation unique ─────────────────────────────────────────────
  useEffect(() => {
    if (!container.current || mapRef.current) return;
    setCleTuiles(acces.cle);
    const depart = vueInitiale(acces.deps);
    // MapLibre lit la position dans l'adresse avant nos réglages : on l'écarte si elle est hors des départements ouverts
    if (location.hash.includes("map=")) history.replaceState(history.state, "", `#map=${depart.zoom}/${depart.center[1]}/${depart.center[0]}`);
    const map = new maplibregl.Map({
      container: container.current,
      style: baseStyle(),
      center: depart.center,
      zoom: depart.zoom,
      maxZoom: 20,
      minZoom: 4,
      attributionControl: { compact: true },
      hash: "map",
      fadeDuration: 0,
      renderWorldCopies: false,
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "bottom-right");
    map.addControl(new maplibregl.GeolocateControl({ trackUserLocation: false }), "bottom-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");

    // ── Emprise visible → store (liste de résultats) ──
    let vpTimer: ReturnType<typeof setTimeout> | undefined;
    const pushViewport = () => {
      const b = map.getBounds();
      useUi.getState().setViewport({ bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], zoom: map.getZoom() });
    };
    // Une carte vide se lit « il n'y a rien ici » : on dit quand c'est une panne, au plus une fois par minute et par source
    const pannes = new Map<string, number>();
    map.on("error", (e) => {
      const source = (e as { sourceId?: string }).sourceId ?? "";
      console.warn("[carte]", source, e.error?.message);
      if (!source.startsWith("v-")) return;
      const enedis = /^v-(hta|bt|postes-htabt)/.test(source), cle = enedis ? "enedis" : "carte";
      if (Date.now() - (pannes.get(cle) ?? 0) < 60_000) return;
      pannes.set(cle, Date.now());
      avis(enedis ? "Enedis ne répond pas : le réseau électrique ne peut pas s'afficher pour le moment." : "Une partie de la carte ne s'est pas chargée. Déplacez-la un peu ou réessayez dans un instant.");
    });
    map.on("moveend", () => {
      try {
        const c = map.getCenter();
        localStorage.setItem(VIEW_KEY, JSON.stringify({ c: [Number(c.lng.toFixed(5)), Number(c.lat.toFixed(5))], z: Number(map.getZoom().toFixed(2)) }));
      } catch { /* stockage indisponible */ }
      clearTimeout(vpTimer);
      vpTimer = setTimeout(pushViewport, 350);
    });

    // ── Outils de dessin : polygone, cercle, isochrone ──
    const draw = { pts: [] as [number, number][], center: null as [number, number] | null, hover: null as [number, number] | null };
    const drawDraft = () => {
      const dm = useUi.getState().drawMode;
      const feats: GeoJSON.Feature[] = [];
      if (dm === "polygon" && draw.pts.length) {
        const pts = draw.hover ? [...draw.pts, draw.hover] : draw.pts;
        feats.push({ type: "Feature", properties: {}, geometry: pts.length >= 3 ? { type: "Polygon", coordinates: [[...pts, pts[0]]] } : { type: "LineString", coordinates: pts } });
        for (const p of draw.pts) feats.push({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: p } });
      }
      if (dm === "circle" && draw.center && draw.hover) {
        feats.push({ type: "Feature", properties: {}, geometry: circlePolygon(draw.center, haversine(draw.center, draw.hover)) });
        feats.push({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: draw.center } });
      }
      setGeoJson(map, "draft", { type: "FeatureCollection", features: feats });
    };
    const resetDraw = () => {
      draw.pts = [];
      draw.center = null;
      draw.hover = null;
      drawDraft();
    };
    const finishPolygon = () => {
      if (draw.pts.length >= 3) useUi.getState().setZone({ type: "Polygon", coordinates: [[...draw.pts, draw.pts[0]]] });
      resetDraw();
    };
    const pushZone = (z: GeoJSON.Polygon | null) => setGeoJson(map, "zone", { type: "FeatureCollection", features: z ? [{ type: "Feature", properties: {}, geometry: z }] : [] });
    // Pendant un dessin, le curseur reste une croix quoi que survole la souris
    let occupe = false;
    const curseur = (c: string) => { map.getCanvas().style.cursor = occupe ? "progress" : useUi.getState().drawMode ? "crosshair" : c; };
    const pushSectors = (secs: ReturnType<typeof useUi.getState>["sectors"]) =>
      setGeoJson(map, "sectors", {
        type: "FeatureCollection",
        features: secs.map((x) => ({ type: "Feature", properties: { color: x.color, label: `${x.name}${x.assignedTo ? ` · ${nomCourt(x.assignedTo)}` : ""}` }, geometry: x.polygon })),
      });
    const unsubDraw = useUi.subscribe((s, prev) => {
      if (s.drawMode !== prev.drawMode) {
        resetDraw();
        curseur("");
        if (s.drawMode) map.doubleClickZoom.disable();
        else map.doubleClickZoom.enable();
      }
      if (s.finishNonce !== prev.finishNonce && s.drawMode === "polygon") finishPolygon();
      if (s.sectors !== prev.sectors && readyRef.current) pushSectors(s.sectors);
      if (s.leftOpen !== prev.leftOpen) setTimeout(() => map.resize(), 50);
      if (s.zone !== prev.zone && readyRef.current) {
        pushZone(s.zone);
        if (s.zone && !prev.zone) {
          const pts = s.zone.coordinates[0];
          const b = new maplibregl.LngLatBounds(pts[0] as [number, number], pts[0] as [number, number]);
          pts.forEach((p) => b.extend(p as [number, number]));
          map.fitBounds(b, { padding: 80, maxZoom: 17, duration: 600 });
        }
      }
    });
    const onKey = (e: KeyboardEvent) => {
      const { drawMode: dm, paletteOpen } = useUi.getState();
      if (!dm || paletteOpen) return;
      if (e.key === "Escape") {
        e.stopPropagation(); // le dessin s'arrête, la fiche ouverte reste
        useUi.getState().setDrawMode(null);
      }
      if (e.key === "Enter" && dm === "polygon" && !(e.target as Element).closest?.("input, textarea, select, button, a")) finishPolygon();
    };
    window.addEventListener("keydown", onKey, true);
    // Double-clic = terminer le polygone (le 2ᵉ clic du double-clic a ajouté un doublon qu'on retire)
    map.on("dblclick", () => {
      if (useUi.getState().drawMode !== "polygon") return;
      draw.pts.pop();
      finishPolygon();
    });
    map.on("mousemove", (e) => {
      if (!useUi.getState().drawMode) return;
      draw.hover = [e.lngLat.lng, e.lngLat.lat];
      drawDraft();
    });
    const handleDrawClick = async (e: MapLayerMouseEvent) => {
      const dm = useUi.getState().drawMode;
      const here: [number, number] = [e.lngLat.lng, e.lngLat.lat];
      if (dm === "polygon") {
        if (draw.pts.length >= 3) {
          const first = map.project(draw.pts[0]);
          if (Math.hypot(first.x - e.point.x, first.y - e.point.y) < 12) return finishPolygon();
        }
        draw.pts.push(here);
        drawDraft();
      } else if (dm === "circle") {
        if (!draw.center) {
          draw.center = here;
        } else {
          const r = haversine(draw.center, here);
          if (r >= 30) useUi.getState().setZone(circlePolygon(draw.center, r));
          resetDraw();
        }
      } else if (dm === "isochrone") {
        if (occupe) return;
        const { mode, minutes } = useUi.getState().iso;
        occupe = true;
        curseur("");
        try {
          const r = await appel<{ geometry: GeoJSON.Polygon }>(`/api/isochrone?lon=${here[0]}&lat=${here[1]}&mode=${mode}&minutes=${minutes}`);
          if (useUi.getState().drawMode === "isochrone") useUi.getState().setZone(r.geometry); // sauf si l'outil a été quitté entre-temps
        } catch (err) {
          avis((err as Error).message);
        } finally {
          occupe = false;
          if (mapRef.current === map) curseur("");
        }
      }
    };

    map.on("load", () => {
      addConforvaLayers(map, encodeFilters(useUi.getState().filters));
      readyRef.current = true;
      if (acces.deps) void addMasque(map, acces.deps).catch(() => undefined);
      sync();
      pushViewport();
      pushSectors(useUi.getState().sectors);
      pushZone(useUi.getState().zone);
    });

    // Survol des parcelles (états de feature : pas de re-rendu de tuile)
    let hoverId: string | null = null;
    const hoverSource = (idu: string) => ({ source: "pci", sourceLayer: "parcelle", id: idu });
    const onMove = (e: MapLayerMouseEvent) => {
      curseur("pointer");
      const id = e.features?.[0]?.properties?.idu as string | undefined;
      if (!id || id === hoverId) return;
      if (hoverId) map.setFeatureState(hoverSource(hoverId), { hover: false });
      hoverId = id;
      map.setFeatureState(hoverSource(id), { hover: true });
    };
    map.on("mousemove", "parcelles-fill", onMove);
    map.on("mouseleave", "parcelles-fill", () => {
      curseur("");
      if (hoverId) map.setFeatureState(hoverSource(hoverId), { hover: false });
      hoverId = null;
    });
    // Zonage PLU : la zone sous la souris est mise en surbrillance et une bulle indique de quoi il s'agit
    let pluId: string | null = null;
    const pluTip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 14, maxWidth: "280px" });
    const pluState = (id: string) => ({ source: "v-plu", sourceLayer: "plu", id });
    const clearPlu = () => {
      if (pluId) map.setFeatureState(pluState(pluId), { hover: false });
      pluId = null;
      pluTip.remove();
    };
    map.on("mousemove", "plu-fill", (e) => {
      if (useUi.getState().drawMode) return clearPlu();
      const f = e.features?.[0];
      if (!f) return clearPlu();
      const id = String(f.id ?? f.properties?.id ?? "");
      if (id !== pluId) {
        if (pluId) map.setFeatureState(pluState(pluId), { hover: false });
        pluId = id;
        if (id) map.setFeatureState(pluState(id), { hover: true });
      }
      const p = f.properties;
      const lines = [p.l ? `Zone ${p.l}` : "", p.lg && p.lg !== p.l ? String(p.lg) : ""].filter(Boolean);
      pluTip.setLngLat(e.lngLat).setDOMContent(popupContent(pluTypeName(String(p.t ?? "?")), lines)).addTo(map);
    });
    map.on("mouseleave", "plu-fill", clearPlu);
    // Mosaïque : ce que vaut le secteur sous la souris (la bulle du PLU a priorité si ses zones sont affichées)
    const hexTip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 14, maxWidth: "260px" });
    map.on("mousemove", "mosaique-fill", (e) => {
      const f = e.features?.[0];
      if (!f || useUi.getState().drawMode || pluId) return void hexTip.remove();
      curseur("pointer");
      const t = sectorText(f.properties);
      hexTip.setLngLat(e.lngLat).setDOMContent(popupContent(t.title, t.lines)).addTo(map);
    });
    map.on("mouseleave", "mosaique-fill", () => {
      curseur("");
      hexTip.remove();
    });
    for (const l of ["dvf-circles", "permis-circles", "copros-circles", "dvf-groups", "permis-groups", "copros-groups"]) {
      map.on("mouseenter", l, () => curseur("pointer"));
      map.on("mouseleave", l, () => curseur(""));
    }

    // Clic : points d'intérêt d'abord (popup), sinon parcelle (fiche)
    map.on("click", (e) => {
      if (useUi.getState().drawMode) return void handleDrawClick(e as MapLayerMouseEvent);
      // Vue large : un clic sur un groupe ou un secteur rapproche la carte
      const groups = map.queryRenderedFeatures(e.point, { layers: ["dvf-groups", "permis-groups", "copros-groups"].filter((l) => map.getLayer(l)) });
      if (groups.length) return void map.easeTo({ center: e.lngLat, zoom: Math.min(15.2, map.getZoom() + 2) });
      if (map.getZoom() >= DATA_ZOOM && map.getZoom() < PARCEL_ZOOM) {
        const hex = map.queryRenderedFeatures(e.point, { layers: ["mosaique-fill"].filter((l) => map.getLayer(l)) });
        if (hex.length) {
          hexTip.remove();
          return void map.easeTo({ center: e.lngLat, zoom: 14.3, duration: 700 });
        }
      }
      const pointLayers = ["dvf-circles", "permis-circles", "copros-circles"].filter((l) => map.getLayer(l));
      const pts = map.queryRenderedFeatures(e.point, { layers: pointLayers });
      if (pts.length) {
        const f = pts[0] as MapGeoJSONFeature;
        const p = f.properties;
        let content: HTMLElement | null = null;
        if (f.layer.id === "dvf-circles") {
          content = popupContent(`Vente du ${fmtDate(p.d as string)}`, [`${eur(p.v)}`, p.p ? `${eur(p.p)}/m²` : "prix/m² non calculable", String(p.t ?? "")]);
        } else if (f.layer.id === "permis-circles") {
          content = popupContent(fmtPermis(p.t as string, p.k as string), [`Autorisé le ${fmtDate(p.d as string)}`, p.nl ? `${p.nl} logement${Number(p.nl) > 1 ? "s" : ""}` : ""].filter(Boolean));
        } else if (f.layer.id === "copros-circles") {
          content = popupContent(String(p.n ?? "Copropriété"), [`${p.lots ?? "?"} lots`, p.per ? `Construite : ${p.per}` : ""].filter(Boolean));
        }
        if (content) {
          new maplibregl.Popup({ closeButton: false, offset: 10 }).setLngLat(e.lngLat).setDOMContent(content).addTo(map);
          return;
        }
      }
      const fs = map.queryRenderedFeatures(e.point, { layers: ["vparcelles-fill", "parcelles-fill"].filter((l) => map.getLayer(l)) });
      const p = fs[0]?.properties;
      const idu = (p?.idu ?? p?.id) as string | undefined;
      if (!idu) return;
      useUi.getState().select({
        idu: String(idu),
        section: p?.section ? String(p.section) : String(idu).slice(8, 10),
        numero: p?.numero ? String(p.numero) : String(idu).slice(10, 14),
        contenance: Number(p?.contenance ?? p?.c) || undefined,
        commune: p?.nom_com ? String(p.nom_com) : undefined,
        codeInsee: String(idu).slice(0, 5),
      });
    });

    return () => {
      unsubDraw();
      window.removeEventListener("keydown", onKey, true);
      useUi.getState().setDrawMode(null);
      clearTimeout(vpTimer);
      map.remove();
      mapRef.current = null;
      readyRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la carte est créée une seule fois
  }, []);

  // ── État → carte ──────────────────────────────────────────────────────
  useEffect(() => useUi.subscribe(sync), []);

  // Filtres : on recharge les tuiles (debounce 250 ms)
  useEffect(() => {
    const t = setTimeout(() => {
      const map = mapRef.current;
      if (map && readyRef.current) setConforvaTiles(map, filtersKey);
    }, 250);
    return () => clearTimeout(t);
  }, [filtersKey]);

  const flyTo = useUi((s) => s.flyTo);
  useEffect(() => {
    if (!flyTo || !mapRef.current) return;
    mapRef.current.flyTo({ center: [flyTo.lng, flyTo.lat], zoom: flyTo.zoom ?? 17, speed: 1.6, essential: true });
    useUi.setState({ flyTo: null }); // déplacement fait : il ne se rejoue pas en revenant sur la carte
  }, [flyTo]);

  // MapLibre impose `position: relative` sur son conteneur : on l'enveloppe dans un bloc absolu.
  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" data-testid="map" />
    </div>
  );
}
