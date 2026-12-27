import { NextResponse } from "next/server";
import { z } from "zod";
import { consumeToken, markVerified } from "@/lib/server/accounts";
import { fail, publicRoute, tooMany } from "@/lib/server/auth-route";
import { allow } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

/** Confirme l'adresse e-mail. N'ouvre pas de session : seule la personne qui connaît le mot de passe se connecte. */
export const POST = publicRoute(z.object({ token: z.string().min(20).max(100) }), async ({ ip, body }) => {
  if (!(await allow("token", ip, 30, 900))) return tooMany();
  const account = await consumeToken(body.token, "verify");
  if (!account) return fail(400, "Ce lien a expiré ou a déjà servi.");
  await markVerified(account.id);
  return NextResponse.json({ ok: true });
});
