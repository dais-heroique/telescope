import { NextResponse, type NextRequest } from "next/server";
import type { ZodType } from "zod";
import { couvre, type Plan } from "@/config/offres";
import { getUser, type User } from "./auth";
import { isWriteBlocked } from "./db";
import { offreRequise, refusZone } from "./garde";
import { dansZone, HorsZone, ScopeBusy, ScopeTooWide } from "./shards";

type Ctx<P> = { params: Promise<P> };

/**
 * Enrobe un Route Handler : authentification (défense en profondeur après le middleware), offre, validation Zod du corps, gestion d'erreurs.
 * `plan` : offre minimale (« essentiel » par défaut) ; `null` pour les routes ouvertes à tout compte (mot de passe, paiement…).
 */
export function route<P extends Record<string, string> = Record<string, string>, B = undefined>(
  opts: { body?: ZodType<B>; admin?: boolean; plan?: Plan | null },
  fn: (a: { req: NextRequest; user: User; params: P; body: B }) => Promise<unknown>,
) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    let user: User | null;
    try {
      user = await getUser();
    } catch (e) {
      console.error("[api] session", e instanceof Error ? e.message : e);
      return NextResponse.json({ error: "Service momentanément indisponible, réessayez." }, { status: 503, headers: { "Retry-After": "2" } });
    }
    if (!user) return NextResponse.json({ error: "Votre session est terminée. Reconnectez-vous." }, { status: 401 });
    if (opts.admin && !user.isAdmin) return NextResponse.json({ error: "Réservé aux administrateurs." }, { status: 403 });
    const min = opts.plan === undefined ? "essentiel" : opts.plan;
    if (min && !couvre(user.plan, min)) return offreRequise(min);
    let body = undefined as B;
    if (opts.body) {
      const parsed = opts.body.safeParse(await req.json().catch(() => null));
      if (!parsed.success) return NextResponse.json({ error: "Certaines informations ne sont pas valables. Vérifiez votre saisie.", details: parsed.error.issues.slice(0, 3).map((i) => i.path.join(".") + ": " + i.message) }, { status: 400 });
      body = parsed.data;
    }
    try {
      const params = await ctx.params;
      const out = await dansZone(user.deps, () => fn({ req, user, params, body }));
      return out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof Response) return e;
      if (e instanceof HorsZone) return refusZone(e);
      if (e instanceof ScopeBusy) return NextResponse.json({ error: "Données momentanément saturées, réessayez dans un instant." }, { status: 503, headers: { "Retry-After": "2" } });
      if (e instanceof ScopeTooWide) return NextResponse.json({ error: "Zone trop large : rapprochez-vous ou dessinez une zone plus petite." }, { status: 400 });
      console.error(`[api] ${req.method} ${req.nextUrl.pathname}`, e instanceof Error ? e.message : e);
      if (isWriteBlocked(e)) return NextResponse.json({ error: "Enregistrement momentanément impossible. Réessayez plus tard." }, { status: 503 });
      return NextResponse.json({ error: "Un problème est survenu de notre côté. Réessayez dans un instant." }, { status: 500 });
    }
  };
}

export const notFound = () => NextResponse.json({ error: "Cet élément n'existe plus." }, { status: 404 });
