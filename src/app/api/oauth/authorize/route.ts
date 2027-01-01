import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/server/api";
import { accountById } from "@/lib/server/accounts";
import { ACCESS_USER, accessVersion, authDisabled } from "@/lib/server/auth";
import { authorize } from "@/lib/server/mcp/oauth";

export const runtime = "nodejs";

const field = z.string().max(4000).optional();
const body = z.object({ client_id: field, redirect_uri: field, response_type: field, code_challenge: field, code_challenge_method: field, state: field });

/** Accord donné par la personne connectée sur la page d'autorisation ; répond par l'adresse de retour vers Claude. */
export const POST = route({ plan: "pro", body }, async ({ user, body }) => {
  const version = authDisabled() ? undefined : user.id === ACCESS_USER ? (accessVersion() ?? undefined) : (await accountById(user.id))?.session_version;
  const out = await authorize(body, user, version);
  if ("error" in out) return NextResponse.json({ error: out.error }, { status: out.status });
  return { redirectTo: out.redirectTo };
});
