import { NextResponse } from "next/server";
import { z } from "zod";
import { passwordProblem } from "@/lib/auth/rules";
import { consumeToken, setPassword } from "@/lib/server/accounts";
import { openSession } from "@/lib/server/auth";
import { fail, publicRoute, tooMany } from "@/lib/server/auth-route";
import { sendPasswordChanged } from "@/lib/server/mailer";
import { allow } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

/** Nouveau mot de passe avec le lien reçu par e-mail (ce qui prouve aussi que l'adresse est la bonne). */
export const POST = publicRoute(z.object({ token: z.string().min(20).max(100), password: z.string().max(400) }), async ({ ip, body }) => {
  const problem = passwordProblem(body.password);
  if (problem) return fail(400, problem, { field: "password" });
  if (!(await allow("token", ip, 30, 900))) return tooMany();
  const account = await consumeToken(body.token, "reset");
  if (!account) return fail(400, "Ce lien a expiré ou a déjà servi. Demandez-en un nouveau.");
  const version = await setPassword(account.id, body.password, true);
  await sendPasswordChanged(account);
  return openSession(NextResponse.json({ ok: true }), account.id, version);
});
