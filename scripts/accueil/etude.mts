/**
 * Fabrique l'exemple d'étude de la page d'accueil (src/config/accueil/etude.json) : un vrai terrain du cadastre, des règles d'urbanisme
 * d'exemple, et trois projets calculés et dessinés par le même code que les vraies études.
 * Usage : npx tsx scripts/accueil/etude.mts <etude.json>   (réponse de /api/faisabilite/<id>). Ni référence ni adresse dans le fichier produit.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { calculer, retenir } from "../../src/lib/faisabilite/calcul";
import { planMasse, volumes, type Dessin } from "../../src/lib/faisabilite/dessin";
import { lignes } from "../../src/lib/faisabilite/textes";
import type { Donnees, Idee, Mesure } from "../../src/lib/faisabilite/types";

const d = (JSON.parse(readFileSync(process.argv[2]!, "utf8")) as { donnees: Donnees }).donnees;
const regles: [Mesure, number][] = [["emprise_max_pct", 45], ["hauteur_max_m", 12], ["recul_voie_m", 0], ["recul_limites_m", 3], ["distance_batiments_m", 4], ["stationnement_par_logement", 1]];
const r = retenir(regles.map(([mesure, valeur]) => ({ mesure, valeur })), true);
const idee = (nom: string, type: Idee["type"], niveaux: number, part: number, taille: number): Idee => ({ nom, idee: "", type, niveaux, part_emprise_pct: part, taille_logement_m2: taille, part_activite_pct: 0, atouts: [], limites: [] });
const arrondi = (x: Dessin): Dessin => JSON.parse(JSON.stringify(x, (_, v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v)));

const projets = [idee("Des maisons", "maisons", 2, 60, 95), idee("Un petit immeuble", "collectif", 3, 80, 62), idee("Des petits logements", "collectif", 4, 100, 42)].map((i) => {
  const s = calculer(d.terrain, r, i, true, d.prix);
  console.log(i.nom, s.logements, s.niveaux, s.alertes, lignes(s));
  return { nom: i.nom, logements: s.logements, maisons: i.type === "maisons", chiffres: lignes(s).filter(([k]) => ["Hauteur", "Surface de plancher", "Parking", "Espaces libres", "Valeur des logements"].includes(k)), plan: arrondi(planMasse(d.terrain, s, true)), volumes: arrondi(volumes(d.terrain, s, true)) };
});
writeFileSync("src/config/accueil/etude.json", JSON.stringify({ surface: Math.round(d.terrain.surface), commune: d.commune, projets }));
