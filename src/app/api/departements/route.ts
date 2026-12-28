import { z } from "zod";
import { route } from "@/lib/server/api";
import { fail, tooMany } from "@/lib/server/auth-route";
import { allow } from "@/lib/server/rate-limit";
import { choisir } from "@/lib/server/zones";

export const runtime = "nodejs";

/** Choix des départements compris dans l'offre. */
export const POST = route({ body: z.object({ deps: z.array(z.string().max(3)).max(10) }) }, async ({ user, body }) => {
  if (!(await allow("departements", user.id, 30, 3600))) return tooMany();
  const refus = await choisir(user.id, user.plan!, body.deps);
  if (refus) return fail(400, refus);
});
