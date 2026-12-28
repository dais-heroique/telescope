import { randomUUID } from "node:crypto";
import { FAISABILITES_ESSAI, FAISABILITES_PAR_MOIS } from "@/config/offres";
import { calculer, retenir } from "@/lib/faisabilite/calcul";
import type { Faisabilite, FaisabiliteResume, Programme, Resultat, Statut } from "@/lib/faisabilite/types";
import { abonnementDe } from "../abonnement";
import { appQuery, appQueryOne, run } from "../db";
import { rassembler } from "./donnees";
import { analyser, ErreurEtude } from "./ia";
import { lireReglement, type Reglement } from "./reglement";

export { iaPrete, ErreurEtude } from "./ia";

/** Au-delà, le serveur qui préparait l'étude a été arrêté : elle ne finira pas. */
const PERDUE_S = 330;
const INTERROMPUE = "L'étude a été interrompue. Relancez-la : elle n'est pas décomptée.";
// Une étude compte si elle est terminée (même supprimée ensuite) ou encore en route
const COMPTE = `owner = ? and created_at >= unixepoch('now', 'start of month') and (statut in ('termine', 'supprime') or (statut = 'en_cours' and updated_at > unixepoch() - ${PERDUE_S}))`;

export interface Demande { idus: string[]; programme: Programme; souhaits: string; demolir: boolean; reglement?: { nom: string; pages: string[] } }
type Ligne = { id: string; titre: string; programme: Programme; statut: Statut; etape: string | null; erreur: string | null; created_at: number; updated_at: number };

const resume = (l: Ligne): FaisabiliteResume => {
  const perdue = l.statut === "en_cours" && l.updated_at < Date.now() / 1000 - PERDUE_S;
  return { id: l.id, titre: l.titre, programme: l.programme, statut: perdue ? "erreur" : l.statut, etape: l.etape, erreur: perdue ? INTERROMPUE : l.erreur, creeLe: l.created_at };
};

/** Études comprises ce mois-ci : moins pendant l'essai gratuit. */
export const maximum = async (owner: string) => ((await abonnementDe(owner))?.status === "trialing" ? FAISABILITES_ESSAI : FAISABILITES_PAR_MOIS);

export async function utilisees(owner: string): Promise<number> {
  return Number((await appQueryOne<{ n: number }>(`select count(*) n from faisabilites where ${COMPTE}`, [owner]))?.n ?? 0);
}
export const lister = async (owner: string) =>
  (await appQuery<Ligne>("select id, titre, programme, statut, etape, erreur, created_at, updated_at from faisabilites where owner = ? and statut != 'supprime' order by created_at desc, rowid desc limit 200", [owner])).map(resume);

export async function lireEtude(owner: string, id: string): Promise<Faisabilite | null> {
  const l = await appQueryOne<Ligne & { donnees: string; resultat: string | null }>("select * from faisabilites where owner = ? and id = ? and statut != 'supprime'", [owner, id]);
  if (!l) return null;
  const d = JSON.parse(l.donnees) as Pick<Faisabilite, "souhaits" | "demolir" | "donnees">;
  return { ...resume(l), souhaits: d.souhaits, demolir: d.demolir, donnees: d.donnees, resultat: l.resultat ? (JSON.parse(l.resultat) as Resultat) : null };
}
/** Le contenu est effacé ; la ligne reste pour le décompte du mois. */
export const supprimer = (owner: string, id: string) => run("update faisabilites set statut = case when statut = 'termine' then 'supprime' else statut end, titre = '', donnees = null, resultat = null where owner = ? and id = ? and statut != 'en_cours'", [owner, id])
  .then(() => run("delete from faisabilites where owner = ? and id = ? and statut = 'erreur'", [owner, id]));

/** Réserve une étude ; `null` si le nombre du mois (`max`) est atteint. */
export async function ouvrir(owner: string, d: Demande, max = FAISABILITES_PAR_MOIS): Promise<string | null> {
  const id = randomUUID().replace(/-/g, "").slice(0, 16);
  const r = await run(
    `insert into faisabilites (id, owner, titre, programme, etape, donnees) select ?, ?, ?, ?, 'Lecture du cadastre et des contraintes', ? where (select count(*) from faisabilites where ${COMPTE}) < ?`,
    [id, owner, d.idus.length > 1 ? `${d.idus.length} parcelles` : `Parcelle ${d.idus[0]!.slice(8, 10)} ${Number(d.idus[0]!.slice(10))}`, d.programme, JSON.stringify({ souhaits: d.souhaits, demolir: d.demolir, donnees: null }), owner, max],
  );
  return r.rowsAffected ? id : null;
}

/** Prépare l'étude, étape par étape. Ne lève jamais : l'échec est écrit dans l'étude. */
export async function realiser(id: string, d: Demande): Promise<void> {
  const etape = (t: string) => run("update faisabilites set etape = ?, updated_at = unixepoch() where id = ?", [t, id]);
  try {
    const { donnees, refs, debut } = await rassembler(d.idus);
    const titre = donnees.adresse ?? [donnees.commune, d.idus[0]!.slice(8)].filter(Boolean).join(", ");
    await run("update faisabilites set titre = ?, etape = ?, updated_at = unixepoch() where id = ?", [titre, "Lecture du règlement d'urbanisme", id]);
    const reg: Reglement | null = d.reglement ? { ...d.reglement, url: null, source: "fourni" } : await lireReglement(refs);
    if (reg) donnees.reglement = { nom: reg.nom, url: reg.url, pages: reg.pages.length, lues: 0, source: reg.source };
    await etape(reg ? `Analyse des règles (${reg.pages.length} pages) et des scénarios` : "Analyse du terrain et des scénarios");
    const { rep, lues } = await analyser(donnees, reg, d.programme, d.souhaits, d.demolir, d.reglement ? null : debut);
    if (donnees.reglement) donnees.reglement.lues = lues;
    const retenues = retenir(rep.regles, Boolean(reg));
    const resultat: Resultat = { ...rep, retenues, scenarios: rep.scenarios.map((s) => calculer(donnees.terrain, retenues, s, d.demolir, donnees.prix)) };
    await run("update faisabilites set statut = 'termine', etape = null, donnees = ?, resultat = ?, updated_at = unixepoch() where id = ?", [JSON.stringify({ souhaits: d.souhaits, demolir: d.demolir, donnees }), JSON.stringify(resultat), id]);
  } catch (e) {
    if (!(e instanceof ErreurEtude)) console.error("[faisabilite]", e instanceof Error ? e.stack : e);
    const m = e instanceof ErreurEtude ? e.message : "L'étude a échoué. Relancez-la : elle n'est pas décomptée.";
    await run("update faisabilites set statut = 'erreur', erreur = ?, etape = null, updated_at = unixepoch() where id = ?", [m, id]).catch(() => undefined);
  }
}
