import { NextResponse } from "next/server";
import { z } from "zod";
import { emailSchema, passwordProblem } from "@/lib/auth/rules";
import { accountByEmail, createAccount, reprendreInscription } from "@/lib/server/accounts";
import { openSession } from "@/lib/server/auth";
import { fail, publicRoute, tooMany } from "@/lib/server/auth-route";
import { mailEnabled, sendAlreadyRegistered, sendVerification } from "@/lib/server/mailer";
import { allow } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

const body = z.object({ email: emailSchema, password: z.string().max(400), name: z.string().trim().max(80).optional() });

/** Création de compte. Avec l'envoi d'e-mails actif, la réponse est la même que l'adresse soit déjà connue ou non. */
export const POST = publicRoute(body, async ({ ip, body }) => {
  const problem = passwordProblem(body.password, body.email);
  if (problem) return fail(400, problem, { field: "password" });
  if (!(await allow("register", ip, 10, 3600))) return tooMany();
  const created = await createAccount(body.email, body.name || null, body.password);
  if (!mailEnabled()) {
    if (!created) return fail(409, "Un compte existe déjà avec cette adresse.", { field: "email" });
    return openSession(NextResponse.json({ ok: true }), created.id, created.session_version);
  }
  let account = created ?? (await accountByEmail(body.email));
  if (account && (await allow("mail", account.email, 3, 3600))) {
    if (!created && !account.email_verified_at) account = await reprendreInscription(account, body.name || null, body.password);
    const sent = await (account.email_verified_at ? sendAlreadyRegistered(account) : sendVerification(account));
    // Envoi d'e-mails en panne : l'inscription continue comme si la confirmation n'existait pas, elle sera redemandée plus tard
    if (!sent) return created ? openSession(NextResponse.json({ ok: true }), created.id, created.session_version) : fail(409, "Un compte existe déjà avec cette adresse.", { field: "email" });
  }
  return NextResponse.json({ ok: true, checkEmail: true });
});
