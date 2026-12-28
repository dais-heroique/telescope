import { emprise } from "./geometrie";
import type { Pt, Scenario, Terrain } from "./types";

/** Dessins d'un scénario, décrits en formes simples : affichés en SVG sur le site et dans le PDF. Axe y vers le bas. */
export interface Forme { pts: Pt[]; fond?: string; trait?: string; epaisseur?: number; tirets?: string; ouvert?: boolean }
export interface Texte { p: Pt; t: string; taille: number; couleur: string; gras?: boolean }
export interface Dessin { vue: [number, number, number, number]; formes: Forme[]; textes: Texte[] }

export const COULEURS = { terrain: "#e9f6ec", limite: "#0f3d2e", voisin: "#f4f4f1", traitVoisin: "#c9cdc6", bati: "#cfd3cd", projet: "#1fb673", projetClair: "#66d79a", projetSombre: "#0c8250", parking: "#d9d4c5", encre: "#0c1b14" };

const milieu = (c: Pt[]): Pt => [c.reduce((s, p) => s + p[0], 0) / c.length, c.reduce((s, p) => s + p[1], 0) / c.length];
const pointsTerrain = (t: Terrain) => t.parcelles.flatMap((p) => p.polygones.flatMap((g) => g[0]!));
/** Longueur « ronde » pour l'échelle graphique. */
const ronde = (m: number) => [5, 10, 20, 25, 50, 100, 200].findLast((v) => v <= m) ?? 5;

export function planMasse(t: Terrain, s: Scenario | null, demolir: boolean): Dessin {
  const [x0, y0, x1, y1] = emprise(pointsTerrain(t));
  const m = Math.max(8, Math.max(x1 - x0, y1 - y0) * 0.14);
  const f = (p: Pt): Pt => [p[0] - x0 + m, y1 + m - p[1]];
  const w = x1 - x0 + 2 * m, h = y1 - y0 + 2 * m, u = Math.max(w, h) / 100;
  const formes: Forme[] = [];
  for (const v of t.voisines) for (const g of v.polygones) formes.push({ pts: g[0]!.map(f), fond: COULEURS.voisin, trait: COULEURS.traitVoisin, epaisseur: 0.18 * u });
  for (const p of t.parcelles) for (const g of p.polygones) {
    formes.push({ pts: g[0]!.map(f), fond: COULEURS.terrain, trait: COULEURS.traitVoisin, epaisseur: 0.15 * u });
    for (const trou of g.slice(1)) formes.push({ pts: trou.map(f), fond: COULEURS.voisin });
  }
  for (const b of t.bati) {
    const retire = b.surTerrain && s && demolir;
    formes.push({ pts: b.contour.map(f), fond: retire ? undefined : COULEURS.bati, trait: "#9aa39b", epaisseur: 0.18 * u, tirets: retire ? `${0.8 * u} ${0.6 * u}` : undefined });
  }
  for (const c of s?.parkings ?? []) formes.push({ pts: c.map(f), fond: COULEURS.parking, trait: "#a79f88", epaisseur: 0.15 * u });
  for (const b of s?.batiments ?? []) formes.push({ pts: b.contour.map(f), fond: COULEURS.projet, trait: COULEURS.limite, epaisseur: 0.3 * u });
  for (const l of t.limites) formes.push({ pts: [f(l.a), f(l.b)], ouvert: true, trait: l.voie ? "#d1495b" : COULEURS.limite, epaisseur: (l.voie ? 0.7 : 0.5) * u });

  const textes: Texte[] = [];
  for (const b of s?.batiments ?? []) textes.push({ p: f(milieu(b.contour)), t: `${b.surface} m²`, taille: Math.min(2.1 * u, Math.sqrt(b.surface) / 4.2), couleur: "#06281c", gras: true });
  for (const c of s?.parkings ?? []) { const [a, b, d] = [c[0]!, c[1]!, c[2]!]; if (Math.min(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(d[0] - b[0], d[1] - b[1])) > 2.4 * u) textes.push({ p: f(milieu(c)), t: "P", taille: 2.2 * u, couleur: "#6d664f", gras: true }); }
  // Échelle et nord
  const e = ronde(w / 4), y = h - 2.4 * u;
  formes.push({ pts: [[2.5 * u, y], [2.5 * u + e, y]], ouvert: true, trait: COULEURS.encre, epaisseur: 0.5 * u });
  textes.push({ p: [2.5 * u + e / 2, y - 1.4 * u], t: `${e} m`, taille: 2.1 * u, couleur: COULEURS.encre });
  const n: Pt = [w - 4 * u, 6.5 * u];
  formes.push({ pts: [[n[0], n[1] - 3.6 * u], [n[0] + 1.3 * u, n[1]], [n[0], n[1] - 0.8 * u], [n[0] - 1.3 * u, n[1]]], fond: COULEURS.encre });
  textes.push({ p: [n[0], n[1] + 2 * u], t: "N", taille: 2.3 * u, couleur: COULEURS.encre, gras: true });
  return { vue: [0, 0, w, h], formes, textes };
}

/** Vue en volume (axonométrie) : le projet en vert, les bâtiments voisins en gris. */
export function volumes(t: Terrain, s: Scenario, demolir: boolean): Dessin {
  const pr = (p: Pt, z: number): Pt => [(p[0] - p[1]) * 0.866, -(p[0] + p[1]) * 0.5 - z];
  const formes: Forme[] = [];
  for (const v of t.voisines) for (const g of v.polygones) formes.push({ pts: g[0]!.map((p) => pr(p, 0)), fond: COULEURS.voisin, trait: "#dfe2dc", epaisseur: 0.15 });
  for (const p of t.parcelles) for (const g of p.polygones) formes.push({ pts: g[0]!.map((q) => pr(q, 0)), fond: COULEURS.terrain, trait: COULEURS.limite, epaisseur: 0.35 });
  for (const c of s.parkings) formes.push({ pts: c.map((p) => pr(p, 0)), fond: COULEURS.parking });
  const blocs = [
    ...t.bati.filter((b) => !(b.surTerrain && demolir)).map((b) => ({ c: b.contour, h: b.hauteur, etages: 0 })),
    ...s.batiments.map((b) => ({ c: b.contour, h: s.hauteur, etages: s.niveaux })),
  ].sort((a, b) => { const m = milieu(b.c), n = milieu(a.c); return m[0] + m[1] - (n[0] + n[1]); });
  for (const b of blocs) {
    const projet = b.etages > 0;
    const sens = Math.sign(b.c.reduce((q, p, i) => { const n = b.c[(i + 1) % b.c.length]!; return q + p[0] * n[1] - n[0] * p[1]; }, 0)) || 1;
    b.c.forEach((p, i) => {
      const n = b.c[(i + 1) % b.c.length]!;
      const nx = (n[1] - p[1]) * sens, ny = -(n[0] - p[0]) * sens; // vers l'extérieur
      if (nx + ny >= 0) return; // face cachée
      const clair = nx < ny;
      formes.push({ pts: [pr(p, 0), pr(n, 0), pr(n, b.h), pr(p, b.h)], fond: projet ? (clair ? COULEURS.projet : COULEURS.projetSombre) : clair ? "#bcc2ba" : "#a9b0a8", trait: projet ? COULEURS.limite : "#9aa39b", epaisseur: 0.12 });
      for (let k = 1; k < b.etages; k++) formes.push({ pts: [pr(p, (b.h * k) / b.etages), pr(n, (b.h * k) / b.etages)], ouvert: true, trait: "#e9f6ec", epaisseur: 0.18 });
    });
    formes.push({ pts: b.c.map((p) => pr(p, b.h)), fond: projet ? COULEURS.projetClair : "#dde1da", trait: projet ? COULEURS.limite : "#9aa39b", epaisseur: 0.18 });
  }
  const cadre = emprise([...pointsTerrain(t).flatMap((p) => [pr(p, 0)]), ...s.batiments.flatMap((b) => b.contour.map((p) => pr(p, s.hauteur)))]);
  const m = Math.max(6, (cadre[2] - cadre[0]) * 0.1);
  return { vue: [cadre[0] - m, cadre[1] - m, cadre[2] - cadre[0] + 2 * m, cadre[3] - cadre[1] + 2 * m], formes, textes: [] };
}
