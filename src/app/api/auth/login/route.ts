import { NextResponse } from "next/server";
import { z } from "zod";
import { emailSchema } from "@/lib/auth/rules";
import { accountByEmail, touchLogin } from "@/lib/server/accounts";
import { accessCodeOk, accessVersion, ACCESS_USER, openSession } from "@/lib/server/auth";
import { fail, publicRoute, tooMany } from "@/lib/server/auth-route";
import { mailEnabled, sendVerification } from "@/lib/server/mailer";
import { checkPassword } from "@/lib/server/password";
import { allow, clear } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

const body = z.union([z.object({ code: z.string().min(1).max(64) }), z.object({ email: emailSchema, password: z.string().min(1).max(200) })]);

/** Connexion par compte (e-mail + mot de passe) ou par code d'accès. */
export const POST = publicRoute(body, async ({ ip, body }) => {
  if ("code" in body) {
    // Le code est court : limite par adresse IP, et plafond quotidien tous visiteurs confondus
    if (!(await allow("code", ip, 8, 600)) || !(await allow("code-total", "tous", 300, 86400))) return tooMany();
    if (!accessCodeOk(body.code.trim())) return fail(401, "Code incorrect.");
    await clear("code", ip);
    return openSession(NextResponse.json({ ok: true }), ACCESS_USER, accessVersion()!);
  }
  if (!(await allow("login-ip", ip, 30, 900)) || !(await allow("login", body.email, 10, 900))) return tooMany();
  const account = await accountByEmail(body.email);
  if (!(await checkPassword(body.password, account?.password_hash)) || !account) return fail(401, "Adresse e-mail ou mot de passe incorrect.");
  await clear("login", body.email);
  if (mailEnabled() && !account.email_verified_at) {
    const parti = !(await allow("mail", account.email, 3, 3600)) || (await sendVerification(account));
    // Envoi d'e-mails en panne : on ne bloque pas une personne qui a le bon mot de passe
    if (parti) return fail(403, "Confirmez d'abord votre adresse : nous venons de vous envoyer un lien par e-mail.", { unverified: true });
  }
  await touchLogin(account.id);
  return openSession(NextResponse.json({ ok: true }), account.id, account.session_version);
});
