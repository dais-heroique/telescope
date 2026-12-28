import { NextResponse } from "next/server";
import { z } from "zod";
import { passwordProblem } from "@/lib/auth/rules";
import { accountById, setPassword } from "@/lib/server/accounts";
import { route } from "@/lib/server/api";
import { openSession } from "@/lib/server/auth";
import { fail, tooMany } from "@/lib/server/auth-route";
import { mailEnabled, sendPasswordChanged } from "@/lib/server/mailer";
import { checkPassword } from "@/lib/server/password";
import { allow } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

/** Changement de mot de passe : les autres appareils sont déconnectés, celui-ci reste ouvert. */
export const POST = route({ plan: null, body: z.object({ current: z.string().max(400), password: z.string().max(400) }) }, async ({ user, body }) => {
  const account = await accountById(user.id);
  if (!account) return fail(403, "Cet accès n'est pas un compte personnel.");
  const problem = passwordProblem(body.password, account.email);
  if (problem) return fail(400, problem, { field: "password" });
  if (!(await allow("password", user.id, 10, 900))) return tooMany();
  if (!(await checkPassword(body.current, account.password_hash))) return fail(401, "Mot de passe actuel incorrect.", { field: "current" });
  const version = await setPassword(account.id, body.password);
  if (mailEnabled()) await sendPasswordChanged(account);
  return openSession(NextResponse.json({ ok: true }), account.id, version);
});
