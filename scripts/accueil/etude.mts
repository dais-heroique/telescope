/**
 * Met une vraie étude sur la page d'accueil (src/config/accueil/etude.json) : ses projets, ses plans et quelques règles lues dans le PLU.
 * Choisir un terrain qui n'appartient pas à un particulier : l'adresse est publique, et le PDF complet se télécharge à côté.
 * Usage : npx tsx scripts/accueil/etude.mts <etude.json>   (réponse de /api/faisabilite/<id>)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { planMasse, volumes, type Dessin } from "../../src/lib/faisabilite/dessin";
import { lignes } from "../../src/lib/faisabilite/textes";
import type { Faisabilite } from "../../src/lib/faisabilite/types";

const { donnees: d, resultat: r } = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as Faisabilite;
if (!d || !r) throw new Error("Étude non terminée");
if (r.regles.some((x) => !x.verifiee)) throw new Error("Une citation n'a pas été retrouvée dans le règlement");
const arrondi = (x: Dessin): Dessin => JSON.parse(JSON.stringify(x, (_, v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v)));
const REGLES = ["Recul sur rue", "Recul sur les voisins", "Hauteur", "Stationnement des logements"];

const projets = r.scenarios.map((s) => ({
  nom: s.nom, logements: s.logements, maisons: s.type === "maisons",
  chiffres: lignes(s).filter(([k]) => ["Hauteur", "Surface de plancher", "Commerce, bureaux ou activité", "Parking", "Espaces libres"].includes(k)),
  plan: arrondi(planMasse(d.terrain, s, false)), volumes: arrondi(volumes(d.terrain, s, false)),
}));
const regles = REGLES.map((t) => r.regles.find((x) => x.theme === t)!).map(({ theme, regle, article, page, citation }) => ({ theme, regle, article, page, citation }));
writeFileSync("src/config/accueil/etude.json", JSON.stringify({ surface: Math.round(d.terrain.surface), commune: d.commune, zone: d.zones[0]!.libelle.replace(" ", ""), projets, regles }));
console.log(projets.map((p) => [p.nom, p.logements, p.chiffres]), regles);
