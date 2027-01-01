import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { IDU_RE } from "@/lib/data/parsers";
import { getBase } from "@/lib/server/parcelle/base";
import { HorsZone, ScopeBusy, withData } from "@/lib/server/shards";
import { getBati } from "@/lib/server/parcelle/bati";
import { getEnergie } from "@/lib/server/parcelle/energie";
import { getEntreprise } from "@/lib/server/parcelle/entreprise";
import { getEnvironnement } from "@/lib/server/parcelle/environnement";
import { getLoyers } from "@/lib/server/parcelle/loyers";
import { getProprietaire } from "@/lib/server/parcelle/proprietaire";
import { getRisques } from "@/lib/server/parcelle/risques";
import { getSynthese } from "@/lib/server/parcelle/synthese";
import { getUrbanisme } from "@/lib/server/parcelle/urbanisme";
import { getVentes } from "@/lib/server/parcelle/ventes";
import { gardeZone } from "@/lib/server/garde";

export const runtime = "nodejs";
export const maxDuration = 30;

const SECTIONS = ["synthese", "bati", "ventes", "energie", "urbanisme", "proprietaire", "risques", "loyers", "environnement", "entreprise"] as const;
type Section = (typeof SECTIONS)[number];

const params = z.object({
  radius: z.coerce.number().min(50).max(3000).default(500),
  type: z.enum(["Maison", "Appartement", "Local industriel. commercial ou assimilé"]).optional(),
  surface: z.coerce.number().min(5).max(5000).optional(),
  bien: z.enum(["appartement", "maison"]).optional(),
  prix: z.coerce.number().min(1).optional(),
});

export async function GET(req: NextRequest, ctx: { params: Promise<{ idu: string; section: string }> }) {
  return gardeZone("essentiel", async () => {
  const { section, ...p } = await ctx.params;
  const idu = p.idu.toUpperCase();
  if (!IDU_RE.test(idu)) return NextResponse.json({ error: "Parcelle introuvable." }, { status: 404 });
  if (!SECTIONS.includes(section as Section)) return NextResponse.json({ error: "Cette rubrique n'existe pas." }, { status: 404 });
  const q = params.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!q.success) return NextResponse.json({ error: "Cette demande n'est pas valable." }, { status: 400 });
  try {
    return await withData({ idus: [idu], near: true }, async () => {
    const base = await getBase(idu);
    if (!base) return NextResponse.json({ error: "Parcelle introuvable." }, { status: 404 });
    const data = await {
      synthese: () => getSynthese(base),
      bati: () => getBati(base),
      ventes: () => getVentes(base, q.data.radius, q.data.type),
      energie: () => getEnergie(base),
      urbanisme: () => getUrbanisme(base),
      proprietaire: () => getProprietaire(base),
      risques: () => getRisques(base),
      loyers: () => getLoyers(base, { surface: q.data.surface, type: q.data.bien, prix: q.data.prix }),
      environnement: () => getEnvironnement(base, q.data.radius),
      entreprise: () => getEntreprise(base),
    }[section as Section]();
    return NextResponse.json(data, { headers: { "Cache-Control": "private, max-age=120" } });
    });
  } catch (e) {
    if (e instanceof HorsZone) throw e;
    if (e instanceof ScopeBusy) return NextResponse.json({ error: "Données momentanément saturées, réessayez dans un instant." }, { status: 503, headers: { "Retry-After": "2" } });
    console.error("parcelle", section, idu, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Un problème est survenu de notre côté. Réessayez dans un instant." }, { status: 500 });
  }
  });
}
