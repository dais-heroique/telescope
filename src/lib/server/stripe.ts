import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { OFFRES, type Plan } from "@/config/offres";
import { appQueryOne, run } from "./db";

/**
 * Appels à Stripe, sans bibliothèque. Variables : STRIPE_SECRET_KEY, STRIPE_PRICE_* (tarifs mensuels) et STRIPE_WEBHOOK_SECRET (facultatif :
 * sans lui, l'état des abonnements est relu chez Stripe au retour du paiement puis toutes les heures).
 */
const API = () => process.env.STRIPE_API_URL ?? "https://api.stripe.com";
const env = (k: string) => (process.env[k] ?? "").trim();
export const stripeEnabled = () => Boolean(env("STRIPE_SECRET_KEY"));

export class StripeError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

type Params = { [k: string]: string | number | boolean | undefined | Params | (string | Params)[] };

/** Objet → formulaire au format attendu par Stripe : a[b][0]=c. */
export function encode(p: Params, prefix = "", out = new URLSearchParams()): URLSearchParams {
  for (const [k, v] of Object.entries(p)) {
    const key = prefix ? `${prefix}[${k}]` : k;
    if (v === undefined) continue;
    if (typeof v === "object") encode(Array.isArray(v) ? Object.fromEntries(v.entries()) : v, key, out);
    else out.append(key, String(v));
  }
  return out;
}

export async function stripe<T>(method: "GET" | "POST" | "DELETE", path: string, params: Params = {}, idempotencyKey?: string): Promise<T> {
  const form = encode(params).toString();
  const res = await fetch(`${API()}/v1/${path}${method === "GET" && form ? `?${form}` : ""}`, {
    method,
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
    headers: { "Stripe-Version": "2024-06-20", Authorization: `Bearer ${env("STRIPE_SECRET_KEY")}`, ...(method === "GET" ? {} : { "Content-Type": "application/x-www-form-urlencoded" }), ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
    body: method === "GET" ? undefined : form,
  });
  const j = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: string } };
  if (!res.ok) throw new StripeError(`Stripe ${method} ${path.replace(/_[A-Za-z0-9]{8,}/g, "_…")} : ${res.status} ${j.error?.code ?? ""} ${j.error?.message ?? ""}`, res.status, j.error?.code);
  return j;
}

interface Price { id: string; active: boolean; currency: string; unit_amount: number | null; livemode: boolean; recurring: { interval: string; interval_count: number } | null; product: { id: string; name: string; active?: boolean } }
export interface Tarifs { prix: Record<Plan, Price>; live: boolean }

let tarifsVus: { exp: number; t: Promise<Tarifs> } | undefined;

/** Les tarifs Stripe des deux offres, reconnus à leur montant mensuel en euros. Erreur si l'un des deux manque. */
export function tarifs(): Promise<Tarifs> {
  if (tarifsVus && tarifsVus.exp > Date.now()) return tarifsVus.t;
  const t = (async () => {
    const ids = [...new Set(Object.keys(process.env).filter((k) => /^STRIPE_PRICE_/.test(k)).map(env).filter(Boolean))];
    const [indiques, { data }] = await Promise.all([
      Promise.all(ids.map((id) => stripe<Price>("GET", `prices/${encodeURIComponent(id)}`, { expand: ["product"] }).catch((e) => void console.error("[stripe]", (e as Error).message)))),
      stripe<{ data: Price[] }>("GET", "prices", { active: true, type: "recurring", limit: 100, expand: ["data.product"] }),
    ]);
    // Tarifs indiqués dans les variables d'abord, puis ceux des produits « Conforva » du compte Stripe
    const trouves = [...indiques.filter((p) => p != null), ...data.filter((p) => p.product.active !== false && /conforva/i.test(p.product.name) && !ids.includes(p.id))];
    const resume = trouves.map((p) => `${p.product?.name} ${(p.unit_amount ?? 0) / 100} ${p.currency}/${p.recurring?.interval ?? "unique"}${p.active ? "" : " (inactif)"}${p.livemode ? "" : " (test)"}`).join(" ; ");
    const prix = Object.fromEntries(OFFRES.map((o) => [o.id, trouves.find((p) => p.active && p.currency === "eur" && p.unit_amount === o.prix * 100 && p.recurring?.interval === "month" && p.recurring.interval_count === 1)]));
    console.log(`[stripe] tarifs : ${resume || "aucun"}`);
    if (!OFFRES.every((o) => prix[o.id])) throw new Error(`tarif Stripe manquant (${OFFRES.filter((o) => !prix[o.id]).map((o) => `${o.prix} €`).join(", ")})`);
    return { prix: prix as Record<Plan, Price>, live: prix.pro!.livemode };
  })();
  tarifsVus = { exp: Date.now() + 3600_000, t };
  t.catch(() => (tarifsVus = undefined));
  return t;
}

/** Réglages de la page Stripe « gérer mon abonnement » : changer d'offre entre les deux, résilier, carte, factures. Créés une fois. */
export async function configurationPortail(t: Tarifs): Promise<string> {
  const [a, b] = [t.prix.essentiel, t.prix.pro];
  const cle = `stripe:portail:${createHash("sha256").update(`v1:${a.id}:${b.id}:${env("STRIPE_SECRET_KEY").slice(0, 12)}`).digest("hex").slice(0, 16)}`;
  const vu = await appQueryOne<{ value: string }>("select value from settings where key = ?", [cle]);
  if (vu) return vu.value;
  const c = await stripe<{ id: string }>("POST", "billing_portal/configurations", {
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      customer_update: { enabled: true, allowed_updates: ["address", "name", "tax_id"] },
      subscription_cancel: { enabled: true, mode: "at_period_end" },
      // Stripe n'accepte le changement d'offre que si les deux tarifs sont sur des produits différents
      subscription_update: a.product.id === b.product.id ? { enabled: false } : {
        enabled: true, default_allowed_updates: ["price"], proration_behavior: "always_invoice",
        products: [{ product: a.product.id, prices: [a.id] }, { product: b.product.id, prices: [b.id] }],
      },
    },
  });
  await run("insert into settings (key, value) values (?, ?) on conflict (key) do update set value = excluded.value", [cle, c.id]);
  return c.id;
}

/** Signature d'un message Stripe : « t=…,v1=… », valable 5 minutes. */
export function signatureOk(body: string, header: string | null, secret = env("STRIPE_WEBHOOK_SECRET"), now = Date.now() / 1000): boolean {
  if (!secret || !header) return false;
  const parts = header.split(",").map((p) => p.split("=") as [string, string]);
  const t = parts.find(([k]) => k === "t")?.[1];
  if (!t || !(Math.abs(now - Number(t)) < 300)) return false;
  const attendu = Buffer.from(createHmac("sha256", secret).update(`${t}.${body}`).digest("hex"));
  return parts.some(([k, v]) => k === "v1" && v?.length === attendu.length && timingSafeEqual(Buffer.from(v), attendu));
}
