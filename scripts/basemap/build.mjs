/**
 * Fabrique le fond de carte « Clair » de Conforva à partir du style officiel « Plan IGN » (tuiles vectorielles de la Géoplateforme) :
 * fond blanc, eau bleue, verdure verte, grands axes chauds, noms lisibles ; relief, clôtures, pylônes et autres détails retirés.
 *   node scripts/basemap/build.mjs [style.json]     → src/config/basemap/clair.json
 */
import { readFileSync, writeFileSync } from "node:fs";

const URL_STYLE = "https://data.geopf.fr/annexes/ressources/vectorTiles/styles/PLAN.IGN/standard.json";
const src = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : await (await fetch(URL_STYLE)).json();

const C = {
  bg: "#ffffff", eau: "#a8d8f2", eauLigne: "#8ccbea", eauTexte: "#2b7fb0",
  bois: "#cfe8c4", boisClair: "#e0f1d7", prairie: "#edf5e3", parc: "#d3edc6", parcTexte: "#3f7d35",
  ville: "#f4f1ec", activite: "#eceaf4", equip: "#efe7f8", bati: "#e9e3da", batiBord: "#d3cabd", batiPublic: "#ded0ef", batiActivite: "#dcdfeb",
  autoroute: "#f59a4a", autorouteBord: "#dd7a24", principale: "#ffcf70", principaleBord: "#e6ac3d", regionale: "#ffe9a3", regionaleBord: "#dcc478",
  locale: "#ffffff", localeBord: "#cfd4dc", rail: "#a5abb8", limite: "#b7a8dc", texte: "#1f2a3d", texte2: "#5b6678",
};

const DROP = /relief - (desert|\d)|glacier|courbe|cloture|clôture|layon|militaire|Règlementee|parc naturel|zone naturelle|Parc marin|cote$|constr|trait perpendic|axe cent|restreint|escalier|sentier|cyclable|Dalle|Péage|peage|Serre|poste electrique|Reservoir|Silo|Chateau d'eau|Barrage|Pecherie|remarquable|bordure|sportif surfacique$|piste|religieux|Marron|Commandement|Elec/i;
const KEEP_SRC = new Set(["fond_opaque", "oro_relief", "ocs_vegetation_surf", "hydro_surf", "ocs_nature_sol_surf", "bati_zai", "bati_zone_surf", "hydro_reseau", "bati_surf", "routier_chemin", "routier_route", "routier_route_sup", "ferre", "ferre_sup", "limite_lin", "routier_surf",
  "toponyme_localite_ponc", "toponyme_routier_numero_lin", "toponyme_routier_odonyme_lin", "toponyme_hydro_ponc", "toponyme_hydro_lin", "toponyme_bati_ponc"]);

function road(l) {
  const ext = /ext[ée]rieur/i.test(l.id);
  if (/autoroute/.test(l.id)) return ext ? C.autorouteBord : C.autoroute;
  if (/principale/.test(l.id)) return ext ? C.principaleBord : C.principale;
  if (/regionale/.test(l.id)) return ext ? C.regionaleBord : C.regionale;
  return ext ? C.localeBord : C.locale;
}

function recolor(l) {
  const sl = l["source-layer"], id = l.id, p = {};
  switch (sl) {
    case "fond_opaque": p["fill-color"] = C.bg; break;
    case "oro_relief": p["fill-color"] = C.boisClair; break;
    case "ocs_vegetation_surf": p["fill-color"] = /boisé|zone boisee|mangrove/i.test(id) ? C.bois : /ouverte/i.test(id) ? C.boisClair : C.prairie; break;
    case "hydro_surf": p["fill-color"] = C.eau; break;
    case "ocs_nature_sol_surf": p["fill-color"] = /sable/i.test(id) ? "#fbf4dc" : "#f0efec"; break;
    case "bati_zone_surf": p["fill-color"] = /activit/.test(id) ? C.activite : C.ville; break;
    case "bati_zai": p["fill-color"] = /Vert/.test(id) ? C.parc : /Autres/.test(id) ? C.equip : /Beige/.test(id) ? "#faf4e6" : "#f1f1f6"; break;
    case "bati_surf":
      p["fill-color"] = /cimetiere/.test(id) ? C.boisClair : /sportif/.test(id) ? C.parc : /public|mairie|gare/.test(id) ? C.batiPublic : /industriel/.test(id) ? C.batiActivite : C.bati;
      if (/Zoom 16|Zoom 15,16/.test(id)) p["fill-outline-color"] = C.batiBord;
      break;
    case "hydro_reseau": p["line-color"] = C.eauLigne; break;
    case "routier_route": case "routier_route_sup": p["line-color"] = road(l); break;
    case "routier_chemin": p["line-color"] = "#d9d2c6"; break;
    case "routier_surf": p["fill-color"] = "#ffffff"; p["fill-outline-color"] = C.localeBord; break;
    case "ferre": case "ferre_sup": p["line-color"] = C.rail; break;
    case "limite_lin": p["line-color"] = C.limite; p["line-opacity"] = 0.8; break;
  }
  const keep = Object.fromEntries(Object.entries(l.paint ?? {}).filter(([k]) => ["line-width", "line-dasharray", "line-offset"].includes(k)));
  return { ...keep, ...p };
}

const FONT = "Source Sans Pro";
function label(l) {
  const sl = l["source-layer"], id = l.id;
  const { "text-field": f, "text-size": s, "text-max-width": mw, "symbol-placement": pl, "symbol-spacing": sp } = l.layout;
  const layout = { "text-field": f, "text-size": s, "text-font": l.layout["text-font"], "text-padding": 4 };
  if (mw !== undefined) layout["text-max-width"] = mw;
  if (pl) layout["symbol-placement"] = pl;
  if (sp) layout["symbol-spacing"] = sp;
  const color = /hydro/.test(sl) ? C.eauTexte : /vert/.test(id) ? C.parcTexte : /importance [1234]|typoA[12345]|\bcommune$/.test(id) ? C.texte : C.texte2;
  return { layout, paint: { "text-color": color, "text-halo-color": "#ffffff", "text-halo-width": 1.6 } };
}

const under = [], labels = [];
for (const l of src.layers) {
  const sl = l["source-layer"];
  if (!KEEP_SRC.has(sl)) continue;
  const base = { id: `f-${under.length + labels.length}`, source: "ign", "source-layer": sl };
  for (const k of ["minzoom", "maxzoom", "filter"]) if (l[k] !== undefined && l[k] !== null) base[k] = l[k];
  if (l.type === "symbol") {
    if (/station|barrage|phare|aeroport|aerodrome|aerogare|religieux|beige|pays|continent/i.test(l.id)) continue;
    if (sl === "toponyme_routier_numero_lin" && /départementale/.test(l.id)) continue;
    if (!l.layout?.["text-field"]) continue;
    const t = label(l);
    if (/numero/.test(sl)) { t.paint = { "text-color": "#9a5313", "text-halo-color": "#ffffff", "text-halo-width": 2 }; t.layout["text-size"] = 11; }
    labels.push({ ...base, type: "symbol", ...t });
    continue;
  }
  if (DROP.test(l.id) || (l.type !== "fill" && l.type !== "line")) continue;
  if (sl === "bati_surf" && l.type === "line") continue;
  const layout = l.type === "line" ? { "line-cap": "round", "line-join": "round" } : undefined;
  under.push({ ...base, type: l.type, ...(layout ? { layout } : {}), paint: recolor(l) });
}
writeFileSync(new URL("../../src/config/basemap/clair.json", import.meta.url), JSON.stringify({ under, labels }));
console.log(under.length, "couches de fond,", labels.length, "couches de noms", FONT ? "" : "");
