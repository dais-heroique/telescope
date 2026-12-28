import { SITE_URL } from "@/lib/env";
import { abonnementDe, gerer } from "@/lib/server/abonnement";
import { accountById } from "@/lib/server/accounts";
import { route } from "@/lib/server/api";
import { fail, tooMany } from "@/lib/server/auth-route";
import { allow } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

/** Carte bancaire, factures, changement d'offre et résiliation : page hébergée par Stripe. */
export const POST = route({ plan: null }, async ({ user }) => {
  const a = await accountById(user.id);
  if (!a || !(await abonnementDe(user.id))) return fail(404, "Aucun abonnement sur ce compte.");
  if (!(await allow("paiement", user.id, 20, 3600))) return tooMany();
  try {
    return { redirectTo: await gerer(a, SITE_URL.replace(/\/$/, "")) };
  } catch (e) {
    console.error("[abonnement] gestion", e instanceof Error ? e.message : e);
    return fail(502, "La page de gestion ne répond pas. Réessayez dans un instant.");
  }
});
