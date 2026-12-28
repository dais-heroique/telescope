import { createHmac } from "node:crypto";
import { CHANGEMENT_JOURS, offre, type Plan } from "@/config/offres";
import { isDep, nomDep } from "@/lib/geo/departements";
import { appQuery, db, ensureSchema } from "./db";

/** Départements choisis par un compte dont l'offre ne couvre pas toute la France. */
interface Ligne { dep: string; chosen_at: number }
const lire = (id: string) => appQuery<Ligne>("select dep, chosen_at from account_departements where account_id = ? order by chosen_at, dep", [id]);

// La carte fait beaucoup de requêtes : 5 s de mémoire suffisent. Un choix pas encore fait n'est jamais mémorisé.
const vus = new Map<string, { exp: number; deps: string[] }>();

/** Départements ouverts à un compte : `null` pour toute la France, liste vide tant que rien n'est choisi. */
export async function departementsDe(id: string, plan: Plan | null): Promise<string[] | null> {
  const max = plan ? offre(plan).departements : 0;
  if (max === null) return null;
  if (!max) return [];
  const hit = vus.get(id);
  // Offre réduite : seuls les premiers départements choisis restent ouverts, en attendant un nouveau choix
  if (hit && hit.exp > Date.now()) return hit.deps.slice(0, max);
  const deps = (await lire(id)).map((l) => l.dep);
  if (vus.size > 2000) vus.clear();
  if (deps.length) vus.set(id, { exp: Date.now() + 5_000, deps });
  return deps.slice(0, max);
}

export interface Choix { max: number; choisis: { dep: string; libreLe: number | null }[] }

/** État du choix pour l'écran : `libreLe` = date (s) à partir de laquelle le département peut être remplacé, `null` s'il l'est déjà. */
export async function choixDe(id: string, plan: Plan): Promise<Choix | null> {
  const max = offre(plan).departements;
  if (max === null) return null;
  const lignes = await lire(id);
  const now = Date.now() / 1000;
  return {
    max,
    choisis: lignes.map((l) => {
      const libre = l.chosen_at + CHANGEMENT_JOURS * 86400;
      return { dep: l.dep, libreLe: lignes.length > max || libre <= now ? null : libre };
    }),
  };
}

/** Enregistre le choix ; renvoie la raison du refus, ou `null` si c'est fait. */
export async function choisir(id: string, plan: Plan, demande: string[]): Promise<string | null> {
  const etat = await choixDe(id, plan);
  if (!etat) return "Votre offre couvre déjà toute la France.";
  const deps = [...new Set(demande)];
  if (!deps.length || !deps.every(isDep)) return "Choisissez au moins un département.";
  if (deps.length > etat.max) return `Votre offre comprend ${etat.max} département${etat.max > 1 ? "s" : ""}.`;
  const retires = etat.choisis.filter((c) => !deps.includes(c.dep));
  const bloque = retires.find((c) => c.libreLe);
  if (bloque) return `${nomDep(bloque.dep)} pourra être remplacé à partir du ${new Date(bloque.libreLe! * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" })}.`;
  const ajoutes = deps.filter((d) => !etat.choisis.some((c) => c.dep === d));
  await ensureSchema();
  if (retires.length || ajoutes.length)
    await db().batch(
      [
        ...retires.map((c) => ({ sql: "delete from account_departements where account_id = ? and dep = ?", args: [id, c.dep] })),
        ...ajoutes.map((d) => ({ sql: "insert or ignore into account_departements (account_id, dep) values (?, ?)", args: [id, d] })),
      ],
      "write",
    );
  vus.delete(id);
  return null;
}

/**
 * Les tuiles sont gardées par le cache public de l'hébergeur, par adresse. Leur adresse porte donc cette clé, propre à l'ensemble de
 * départements ouverts et impossible à deviner : sans elle, la réponse n'est jamais mise en commun.
 */
export const cleTuiles = (deps: string[] | null) =>
  createHmac("sha256", process.env.AUTH_SECRET || "dev").update(`tuiles:${deps ? [...deps].sort().join(",") : "FR"}:${new Date().toISOString().slice(0, 7)}`).digest("base64url").slice(0, 16);
