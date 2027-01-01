import { NextResponse } from "next/server";
import { IDU_RE } from "@/lib/data/parsers";
import { getBase } from "@/lib/server/parcelle/base";
import { HorsZone, ScopeBusy, withData } from "@/lib/server/shards";
import { gardeZone } from "@/lib/server/garde";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ idu: string }> }) {
  return gardeZone("essentiel", async () => {
  const idu = (await ctx.params).idu.toUpperCase();
  if (!IDU_RE.test(idu)) return NextResponse.json({ error: "Parcelle introuvable." }, { status: 404 });
  try {
    const base = await withData({ idus: [idu], near: true }, () => getBase(idu));
    if (!base) return NextResponse.json({ error: "Parcelle introuvable." }, { status: 404 });
    return NextResponse.json(base, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (e) {
    if (e instanceof HorsZone) throw e;
    if (e instanceof ScopeBusy) return NextResponse.json({ error: "Données momentanément saturées, réessayez dans un instant." }, { status: 503, headers: { "Retry-After": "2" } });
    console.error("parcelle base", idu, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Un problème est survenu de notre côté. Réessayez dans un instant." }, { status: 500 });
  }
  });
}
