import { NextResponse } from "next/server";
import { accountById, revokeSessions } from "@/lib/server/accounts";
import { route } from "@/lib/server/api";
import { openSession } from "@/lib/server/auth";
import { fail } from "@/lib/server/auth-route";

export const runtime = "nodejs";

/** Déconnecte tous les autres appareils (et Claude, s'il était connecté). */
export const POST = route({ plan: null }, async ({ user }) => {
  if (!(await accountById(user.id))) return fail(403, "Cet accès n'est pas un compte personnel.");
  return openSession(NextResponse.json({ ok: true }), user.id, await revokeSessions(user.id));
});
