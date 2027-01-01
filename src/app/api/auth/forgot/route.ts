import { after, NextResponse } from "next/server";
import { z } from "zod";
import { emailSchema } from "@/lib/auth/rules";
import { accountByEmail } from "@/lib/server/accounts";
import { fail, publicRoute, tooMany } from "@/lib/server/auth-route";
import { mailEnabled, sendReset } from "@/lib/server/mailer";
import { allow } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

/** Mot de passe oublié : la réponse ne dit jamais si l'adresse correspond à un compte. */
export const POST = publicRoute(z.object({ email: emailSchema }), async ({ ip, body }) => {
  if (!mailEnabled()) return fail(503, "La réinitialisation par e-mail n'est pas encore disponible.");
  if (!(await allow("forgot", ip, 10, 3600))) return tooMany();
  const account = await accountByEmail(body.email);
  // Après la réponse : sinon le temps d'envoi trahirait l'existence du compte
  if (account) after(async () => void ((await allow("mail", account.email, 3, 3600)) && (await sendReset(account))));
  return NextResponse.json({ ok: true });
});
