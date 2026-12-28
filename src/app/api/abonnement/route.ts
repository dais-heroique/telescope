import { z } from "zod";
import { PLANS } from "@/config/offres";
import { SITE_URL } from "@/lib/env";
import { payer } from "@/lib/server/abonnement";
import { accountById } from "@/lib/server/accounts";
import { route } from "@/lib/server/api";
import { fail, tooMany } from "@/lib/server/auth-route";
import { allow } from "@/lib/server/rate-limit";
import { iaPrete } from "@/lib/server/faisabilite/ia";
import { stripeEnabled } from "@/lib/server/stripe";

export const runtime = "nodejs";

/** Choix d'une offre → adresse de la page de paiement Stripe. */
export const POST = route({ plan: null, body: z.object({ plan: z.enum(PLANS) }) }, async ({ user, body }) => {
  const a = await accountById(user.id);
  if (!a) return fail(403, "Créez d'abord un compte pour vous abonner.");
  if (!stripeEnabled()) return fail(503, "Le paiement n'est pas disponible pour le moment.");
  if (body.plan === "ultime" && !iaPrete()) return fail(503, "L'offre Ultime ouvre bientôt.");
  if (!(await allow("paiement", user.id, 20, 3600))) return tooMany();
  try {
    return { redirectTo: await payer(a, body.plan, SITE_URL.replace(/\/$/, "")) };
  } catch (e) {
    console.error("[abonnement]", e instanceof Error ? e.message : e);
    return fail(502, "La page de paiement ne répond pas. Réessayez dans un instant.");
  }
});
