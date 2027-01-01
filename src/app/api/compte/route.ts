import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { parseFilters } from "@/lib/filters";
import { countIn, landCanMatch } from "@/lib/server/overview";
import { ScopeBusy, ScopeTooWide, withOverview } from "@/lib/server/shards";
import { gardeZone } from "@/lib/server/garde";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bboxSchema = z.tuple([z.number().min(-180).max(180), z.number().min(-85).max(85), z.number().min(-180).max(180), z.number().min(-85).max(85)]);

/** Nombre de biens correspondant aux filtres dans la vue large : /api/compte?bbox=o,s,e,n&f=<filtres> → { total } (null si indisponible). */
export async function GET(req: NextRequest) {
  return gardeZone("essentiel", async () => {
  const bb = bboxSchema.safeParse((req.nextUrl.searchParams.get("bbox") ?? "").split(",").map(Number));
  if (!bb.success || bb.data[2] - bb.data[0] > 2.5 || bb.data[3] - bb.data[1] > 2) return NextResponse.json({ total: null });
  let filters;
  try {
    filters = parseFilters(req.nextUrl.searchParams.get("f"));
  } catch {
    return NextResponse.json({ error: "Ces filtres ne sont pas valables." }, { status: 400 });
  }
  try {
    const total = await withOverview(bb.data, landCanMatch(filters), (files) => countIn(files, bb.data, filters));
    return NextResponse.json({ total }, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (e) {
    if (e instanceof ScopeTooWide || e instanceof ScopeBusy) return NextResponse.json({ total: null });
    console.error("compte", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Un problème est survenu de notre côté. Réessayez dans un instant." }, { status: 500 });
  }
  });
}
