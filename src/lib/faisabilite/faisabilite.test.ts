import { describe, expect, it } from "vitest";
import { calculer, niveauxPossibles, retenir } from "./calcul";
import { planMasse, volumes } from "./dessin";
import { aire, dans, distanceSegment, limitesDe } from "./geometrie";
import type { Idee, Pt, Terrain } from "./types";

const rect = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
const parcelle = (idu: string, r: Pt[]) => ({ idu, contenance: Math.round(aire(r)), polygones: [[r]] });
/** Terrain 40 × 50 m, rue au sud, voisins sur les trois autres côtés. */
function terrain(bati: Terrain["bati"] = []): Terrain {
  const parcelles = [parcelle("A", rect(0, 0, 40, 25)), parcelle("B", rect(0, 25, 40, 25))];
  const voisines = [parcelle("V1", rect(-30, 0, 30, 50)), parcelle("V2", rect(40, 0, 30, 50)), parcelle("V3", rect(-30, 50, 100, 30))];
  return { origine: [0, 0], parcelles, voisines, bati, limites: limitesDe(parcelles, voisines), surface: 2000 };
}
const idee: Idee = { nom: "Petit collectif", idee: "", type: "collectif", niveaux: 3, part_emprise_pct: 100, taille_logement_m2: 60, part_activite_pct: 0, atouts: [], limites: [] };
const regles = retenir([
  { mesure: "emprise_max_pct", valeur: 40 }, { mesure: "emprise_max_pct", valeur: 30 }, { mesure: "hauteur_max_m", valeur: 9 }, { mesure: "recul_voie_m", valeur: 5 },
  { mesure: "recul_limites_m", valeur: 4 }, { mesure: "espaces_verts_min_pct", valeur: 30 }, { mesure: "stationnement_par_logement", valeur: 1 }, { mesure: "recul_limites_m", valeur: 900 },
], true);

describe("terrain", () => {
  it("reconnaît la rue, les voisins, et ignore la limite entre deux parcelles réunies", () => {
    const l = terrain().limites;
    const long = (v: boolean) => Math.round(l.filter((x) => x.voie === v).reduce((s, x) => s + Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]), 0));
    expect(long(true)).toBe(40);
    expect(long(false)).toBe(140);
  });
});

describe("règles retenues", () => {
  it("garde la plus contraignante et écarte les valeurs impossibles", () => {
    expect(regles.emprise_max_pct).toEqual({ valeur: 30, origine: "reglement" });
    expect(regles.recul_limites_m.valeur).toBe(4);
  });
  it("distingue « sans limite écrite » et « supposé faute de texte »", () => {
    expect(retenir([], true).emprise_max_pct).toEqual({ valeur: null, origine: "libre" });
    expect(retenir([], false).emprise_max_pct).toEqual({ valeur: 40, origine: "hypothese" });
  });
  it("limite les niveaux par la hauteur", () => expect(niveauxPossibles(regles, 6)).toBe(3));
});

describe("scénario", () => {
  const t = terrain();
  const s = calculer(t, regles, idee, true, [{ type: "Appartement", median: 4000, n: 20 }]);
  it("respecte l'emprise, les reculs et l'espace entre bâtiments", () => {
    expect(s.emprise).toBeGreaterThan(400);
    expect(s.emprise).toBeLessThanOrEqual(601);
    for (const b of s.batiments) for (const p of b.contour) {
      expect(dans([p[0] * 0.999 + 0.02, p[1] * 0.999 + 0.025], t.parcelles.flatMap((x) => x.polygones))).toBe(true);
      for (const l of t.limites) expect(distanceSegment(p, l.a, l.b)).toBeGreaterThanOrEqual((l.voie ? 5 : 4) - 0.6);
    }
  });
  it("calcule surfaces, logements, parking et espaces verts de façon cohérente", () => {
    expect(s.sdp).toBeCloseTo(s.emprise * 3 * 0.9, -1);
    expect(s.logements).toBe(Math.floor((s.emprise * 3 * 0.9 * 0.85) / 60));
    expect(s.placesRequises).toBe(s.logements);
    expect(s.placesSol).toBeLessThanOrEqual(s.placesRequises);
    expect(s.vertPct).toBeGreaterThanOrEqual(29);
    expect(s.valeurVente).toBeGreaterThan(0);
  });
  it("garde le bâti existant quand on ne démolit pas", () => {
    const avec = terrain([{ contour: rect(5, 28, 15, 12).slice(0, 4), hauteur: 6, surTerrain: true }]);
    const g = calculer(avec, regles, idee, false, []);
    expect(g.empriseGardee).toBe(180);
    expect(g.emprise + g.empriseGardee).toBeLessThanOrEqual(601);
    for (const b of g.batiments) for (const p of b.contour) expect(dans(p, [[rect(4, 27, 17, 14)]])).toBe(false);
  });
  it("prévient quand rien ne tient", () => {
    const r = retenir([{ mesure: "recul_limites_m", valeur: 25 }], true);
    const vide = calculer(t, r, idee, true, []);
    expect(vide.logements).toBe(0);
    expect(vide.alertes[0]).toContain("Aucun bâtiment");
  });
  it("reste dans la bande constructible, côté rue", () => {
    const b = calculer(t, retenir([{ mesure: "recul_voie_m", valeur: 0 }, { mesure: "profondeur_max_m", valeur: 15 }, { mesure: "recul_limites_m", valeur: 3 }], true), idee, true, []);
    expect(b.batiments.length).toBeGreaterThan(0);
    for (const x of b.batiments) for (const p of x.contour) {
      expect(p[1]).toBeLessThanOrEqual(15.5);
      expect(Math.min(p[0], 40 - p[0])).toBeGreaterThanOrEqual(3);
    }
  });
  it("à taille égale, se place près de la rue", () => {
    const m = calculer(t, retenir([], true), { ...idee, type: "maisons", niveaux: 2, taille_logement_m2: 100 }, true, []);
    expect(Math.min(...m.batiments[0]!.contour.map((p) => p[1]))).toBeLessThan(1);
  });
  it("n'exige pas de parking quand le règlement en dispense", () => {
    const sans = retenir([{ mesure: "stationnement_par_logement", valeur: 0 }, { mesure: "m2_par_place_activite", valeur: 0 }], true);
    expect(calculer(t, sans, { ...idee, type: "mixte", part_activite_pct: 30 }, true, []).placesRequises).toBe(0);
    expect(retenir([{ mesure: "m2_par_place_activite", valeur: 0 }, { mesure: "m2_par_place_activite", valeur: 40 }], true).m2_par_place_activite.valeur).toBe(40);
  });
  it("pose des maisons séparées", () => {
    const m = calculer(t, regles, { ...idee, type: "maisons", niveaux: 2, taille_logement_m2: 100 }, true, []);
    expect(m.logements).toBe(m.batiments.length);
    expect(m.logements).toBeGreaterThanOrEqual(3);
  });
  it("remplit un grand terrain de maisons en un temps raisonnable", () => {
    const parcelles = [parcelle("A", rect(0, 0, 300, 180))];
    const grand: Terrain = { origine: [0, 0], parcelles, voisines: [], bati: [], limites: limitesDe(parcelles, []), surface: 54_000 };
    const t0 = Date.now();
    const m = calculer(grand, regles, { ...idee, type: "maisons", niveaux: 2, taille_logement_m2: 95 }, true, []);
    expect(m.logements).toBeGreaterThan(40);
    expect(Date.now() - t0).toBeLessThan(8000);
  });
  it("dessine le plan et les volumes", () => {
    expect(planMasse(t, s, true).formes.length).toBeGreaterThan(8);
    expect(volumes(t, s, true).vue[2]).toBeGreaterThan(40);
  });
});
