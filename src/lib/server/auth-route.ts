import { NextResponse, type NextRequest } from "next/server";
import type { ZodType } from "zod";
import { ipOf } from "./rate-limit";

/** Enveloppe des routes de compte accessibles sans session : lecture du formulaire et erreurs en clair. */
export function publicRoute<B>(schema: ZodType<B>, fn: (a: { req: NextRequest; ip: string; body: B }) => Promise<NextResponse>) {
  return async (req: NextRequest) => {
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return fail(400, parsed.error.issues[0]?.message ?? "Formulaire incomplet.");
    try {
      return await fn({ req, ip: ipOf(req), body: parsed.data });
    } catch (e) {
      console.error(`[auth] ${req.nextUrl.pathname}`, e instanceof Error ? e.message : e);
      return fail(503, "Service momentanément indisponible, réessayez dans quelques minutes.");
    }
  };
}

export const fail = (status: number, error: string, extra: Record<string, unknown> = {}) => NextResponse.json({ error, ...extra }, { status });
export const tooMany = () => fail(429, "Trop d'essais. Réessayez dans quelques minutes.");
