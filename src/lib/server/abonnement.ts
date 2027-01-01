import { ESSAI_JOURS, isPlan, offre, PLANS, type Plan } from "@/config/offres";
import type { Account } from "./accounts";
import { appQueryOne, run } from "./db";
import { configurationPortail, stripe, stripeEnabled, StripeError, tarifs } from "./stripe";

/** Abonnement d'un compte, recopié de Stripe (qui fait foi). Un compte sans ligne, ou sans offre, n'a pas accès à l'outil. */
export interface Abonnement { account_id: string; customer_id: string; subscription_id: string | null; plan: Plan | null; status: string | null; period_end: number | null; cancel_at_end: number; checked_at: number }

const RELIRE_S = 3600;
// past_due : paiement refusé, Stripe réessaie encore ; l'accès reste ouvert pendant ce temps
const OUVERTS = ["active", "trialing", "past_due"];

const vus = new Map<string, { exp: number; plan: Plan | null }>();
export const oublier = (id: string) => vus.delete(id);
const lire = (id: string) => appQueryOne<Abonnement>("select * from subscriptions where account_id = ?", [id]);

interface Sub { id: string; status: string; cancel_at_period_end: boolean; cancel_at?: number | null; current_period_end?: number; items: { data: { id: string; current_period_end?: number; price: { id: string; metadata?: { offre?: string } } }[] } }

const inconnu = (e: unknown) => e instanceof StripeError && e.code === "resource_missing";

/** Tous les abonnements d'un client ; aucun s'il a été supprimé chez Stripe. */
const abonnementsStripe = (customer: string) =>
  stripe<{ data: Sub[] }>("GET", "subscriptions", { customer, status: "all", limit: 20 }).then((r) => r.data, (e) => {
    if (inconnu(e)) return [] as Sub[];
    throw e;
  });

/** Ferme les pages de paiement restées ouvertes, pour qu'on ne puisse pas payer deux fois. */
async function fermerPaiements(customer: string) {
  const { data } = await stripe<{ data: { id: string }[] }>("GET", "checkout/sessions", { customer, status: "open", limit: 20 }).catch((e) => {
    if (inconnu(e)) return { data: [] };
    throw e;
  });
  // déjà payée ou expirée entre-temps : rien à fermer
  await Promise.all(data.map((s) => stripe("POST", `checkout/sessions/${s.id}/expire`).catch(() => undefined)));
}

/** Relit l'abonnement chez Stripe et l'enregistre. */
export async function synchroniser(accountId: string): Promise<{ abo: Abonnement | null; sub: Sub | null }> {
  const connu = await lire(accountId);
  if (!connu || !stripeEnabled()) return { abo: connu ?? null, sub: null };
  const data = await abonnementsStripe(connu.customer_id);
  // L'offre est écrite sur le tarif lui-même : un abonné garde son accès même si le prix de vente change ensuite
  const planDe = (s: Sub): Plan | null => PLANS.findLast((p) => s.items.data.some((i) => i.price.metadata?.offre === p)) ?? null;
  const ouverts = data.filter((s) => OUVERTS.includes(s.status) && planDe(s));
  const sub = PLANS.map((p) => ouverts.find((s) => planDe(s) === p)).findLast(Boolean) ?? null;
  const fin = sub ? (sub.cancel_at ?? sub.items.data[0]?.current_period_end ?? sub.current_period_end ?? null) : null;
  // Client supprimé chez Stripe : le statut connu reste, pour que l'essai gratuit ne recommence pas
  await run("update subscriptions set subscription_id = ?, plan = ?, status = ?, period_end = ?, cancel_at_end = ?, checked_at = unixepoch() where account_id = ?", [
    sub?.id ?? null, sub ? planDe(sub) : null, sub?.status ?? data[0]?.status ?? connu.status, fin, sub && (sub.cancel_at_period_end || sub.cancel_at) ? 1 : 0, accountId,
  ]);
  oublier(accountId);
  return { abo: (await lire(accountId)) ?? null, sub };
}

export async function abonnementDe(accountId: string): Promise<Abonnement | null> {
  const a = await lire(accountId);
  if (!a?.plan || Date.now() / 1000 - a.checked_at < RELIRE_S) return a ?? null;
  // Stripe injoignable : on garde le dernier état connu
  return synchroniser(accountId).then((r) => r.abo, (e) => (console.error("[abonnement]", (e as Error).message), a));
}

/** Offre active d'un compte (mémoire de 30 s : la carte fait beaucoup de requêtes). */
export async function planDe(accountId: string): Promise<Plan | null> {
  const hit = vus.get(accountId);
  if (hit && hit.exp > Date.now()) return hit.plan;
  const p = (await abonnementDe(accountId))?.plan;
  const plan = isPlan(p) ? p : null;
  if (vus.size > 2000) vus.clear();
  // Pas d'offre : mémoire très courte, pour que l'accès s'ouvre dès le paiement quelle que soit l'instance du serveur
  vus.set(accountId, { exp: Date.now() + (plan ? 30_000 : 2_000), plan });
  return plan;
}

async function clientStripe(a: Account, nouveau = false): Promise<string> {
  const connu = nouveau ? null : await lire(a.id);
  if (connu) return connu.customer_id;
  const c = await stripe<{ id: string }>("POST", "customers", { email: a.email, preferred_locales: ["fr"], metadata: { account_id: a.id } }, nouveau ? undefined : `client-${a.id}`);
  await run(`insert into subscriptions (account_id, customer_id) values (?, ?) on conflict (account_id) do ${nouveau ? "update set customer_id = excluded.customer_id" : "nothing"}`, [a.id, c.id]);
  return (await lire(a.id))!.customer_id;
}

/** Un seul essai gratuit par compte : jamais après un premier abonnement, même arrêté. */
export const essaiPossible = (a: Abonnement | null) => !a?.status;

/** Adresse de la page de paiement ; pour un compte déjà abonné, confirmation du changement d'offre. */
export async function payer(a: Account, plan: Plan, site: string): Promise<string> {
  const t = await tarifs();
  const client = await clientStripe(a);
  const { abo, sub } = await synchroniser(a.id);
  if (sub) return abo?.plan === plan ? `${site}/abonnement` : gerer(a, site, plan);
  await fermerPaiements(client);
  const essai = abo && essaiPossible(abo) ? ESSAI_JOURS : undefined;
  const ouvrir = async (customer: string) => {
    const page = {
      mode: "subscription", customer, client_reference_id: a.id, locale: "fr",
      adaptive_pricing: { enabled: false }, // toujours en euros, comme sur le site
      line_items: [{ price: t.prix[plan].id, quantity: 1 }],
      subscription_data: { trial_period_days: essai, metadata: { account_id: a.id, offre: offre(plan).nom } },
      success_url: `${site}/abonnement?retour=paiement`, cancel_url: `${site}/abonnement?offre=${plan}`,
    };
    const marque = { branding_settings: { display_name: "Conforva", button_color: "#0f3d2e", background_color: "#f5f8f4", icon: { type: "url", url: `${site}/logo/icone-512.png` } } };
    try {
      return await stripe<{ url: string }>("POST", "checkout/sessions", { ...page, ...marque }, undefined, "2025-09-30.clover");
    } catch (e) {
      if (!(e instanceof StripeError) || e.status !== 400 || inconnu(e)) throw e;
      console.error("[abonnement] page sans logo", e.message); // l'habillage ne doit jamais empêcher de payer
      return stripe<{ url: string }>("POST", "checkout/sessions", page);
    }
  };
  try {
    return (await ouvrir(client)).url;
  } catch (e) {
    if (!inconnu(e)) throw e;
    return (await ouvrir(await clientStripe(a, true))).url; // client supprimé chez Stripe : on en recrée un
  }
}

/** Page Stripe de gestion (carte, factures, résiliation), ou confirmation d'un changement d'offre. */
export async function gerer(a: Account, site: string, vers?: Plan): Promise<string> {
  const t = await tarifs();
  const { sub } = await synchroniser(a.id);
  const item = sub?.items.data[0];
  const s = await stripe<{ url: string }>("POST", "billing_portal/sessions", {
    customer: (await lire(a.id))!.customer_id, configuration: await configurationPortail(t), locale: "fr", return_url: `${site}/abonnement?retour=gestion`,
    flow_data: vers && sub && item ? {
      type: "subscription_update_confirm",
      subscription_update_confirm: { subscription: sub.id, items: [{ id: item.id, price: t.prix[vers].id, quantity: 1 }] },
      after_completion: { type: "redirect", redirect: { return_url: `${site}/abonnement?retour=gestion` } },
    } : undefined,
  });
  return s.url;
}

/** Avant de supprimer un compte : arrête tout abonnement en cours, sinon Stripe continuerait de prélever. */
export async function resilierTout(accountId: string): Promise<void> {
  const a = await lire(accountId);
  if (!a || !stripeEnabled()) return;
  await fermerPaiements(a.customer_id);
  const data = await abonnementsStripe(a.customer_id);
  for (const s of data) if (!["canceled", "incomplete_expired"].includes(s.status)) await stripe("DELETE", `subscriptions/${s.id}`);
}

export const compteDuClient = (customerId: string) => appQueryOne<{ account_id: string }>("select account_id from subscriptions where customer_id = ?", [customerId]);
