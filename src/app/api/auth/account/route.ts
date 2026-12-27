import { NextResponse } from "next/server";
import { z } from "zod";
import { accountById, deleteAccount, renameAccount } from "@/lib/server/accounts";
import { route } from "@/lib/server/api";
import { SESSION_COOKIE } from "@/lib/server/auth";
import { fail, tooMany } from "@/lib/server/auth-route";
import { checkPassword } from "@/lib/server/password";
import { allow } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

const patch = z.object({ name: z.string().trim().max(80) });
export const PATCH = route({ body: patch }, async ({ user, body }) => {
  if (!(await accountById(user.id))) return fail(403, "Cet accès n'est pas un compte personnel.");
  await renameAccount(user.id, body.name || null);
  return { ok: true };
});

/** Suppression définitive du compte et de ses données, mot de passe exigé. */
export const DELETE = route({ body: z.object({ password: z.string().max(400) }) }, async ({ user, body }) => {
  const account = await accountById(user.id);
  if (!account) return fail(403, "Cet accès n'est pas un compte personnel.");
  if (!(await allow("password", user.id, 10, 900))) return tooMany();
  if (!(await checkPassword(body.password, account.password_hash))) return fail(401, "Mot de passe incorrect.");
  await deleteAccount(account.id);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
});
