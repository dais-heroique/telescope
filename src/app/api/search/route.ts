import { HorsZone, ScopeBusy } from "@/lib/server/shards";
import { NextResponse, type NextRequest } from "next/server";
import { searchParcels, searchSchema } from "@/lib/server/search";
import { gardeZone } from "@/lib/server/garde";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  return gardeZone("essentiel", async () => {
  const parsed = searchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Cette demande n'est pas valable." }, { status: 400 });
  try {
    const res = await searchParcels(parsed.data);
    return NextResponse.json({ ...res, rows: res.rows.slice(parsed.data.offset, parsed.data.offset + parsed.data.limit), offset: parsed.data.offset });
  } catch (e) {
    if (e instanceof HorsZone) throw e;
    if (e instanceof ScopeBusy) return NextResponse.json({ error: "Données momentanément saturées, réessayez dans un instant." }, { status: 503, headers: { "Retry-After": "2" } });
    console.error("search", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Un problème est survenu de notre côté. Réessayez dans un instant." }, { status: 500 });
  }
  });
}
