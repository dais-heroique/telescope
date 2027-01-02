import { gzipSync } from "node:zlib";
import { NextResponse, type NextRequest } from "next/server";
import { parseFilters } from "@/lib/filters";
import { landCanMatch } from "@/lib/server/overview";
import { HorsZone, ScopeBusy, ScopeTooWide, tileBBox, withData, withOverview } from "@/lib/server/shards";
import { isExternalLayer, isWide, MIN_ZOOM, renderTile, renderWideTile, TILE_LAYERS, type TileLayer } from "@/lib/server/tiles";
import { gardeZone } from "@/lib/server/garde";
import { cleTuiles } from "@/lib/server/zones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Tuiles vectorielles (MVT) générées depuis libSQL : /api/tiles/{couche}/{z}/{x}/{y}.pbf?f=<filtres>
 * (le middleware authentifie avant le cache CDN ; les données sont des données publiques).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ layer: string; z: string; x: string; y: string }> }) {
  return gardeZone("essentiel", async (user) => {
  const { layer, z, x, y } = await ctx.params;
  const zi = Number(z), xi = Number(x), yi = Number(y.replace(/\.pbf$/, ""));
  if (!TILE_LAYERS.includes(layer as TileLayer) || ![zi, xi, yi].every(Number.isInteger) || zi < 0 || zi > 22 || xi < 0 || yi < 0 || xi >= 2 ** zi || yi >= 2 ** zi) {
    return NextResponse.json({ error: "tuile invalide" }, { status: 400 });
  }
  // Seule une adresse portant la clé des départements de la personne peut être gardée par le cache public
  const commun = user !== null && req.nextUrl.searchParams.get("k") === cleTuiles(user.deps);
  const headers = { "Cache-Control": commun ? "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" : "private, max-age=300", "Content-Type": "application/x-protobuf" };
  if (zi < MIN_ZOOM[layer as TileLayer]) return new NextResponse(null, { status: 204, headers });
  // Tuile vide : parfois un département en cours de construction ou une source momentanément absente, d'où une mémoire courte
  const vide = () => new NextResponse(null, { status: 204, headers: { ...headers, "Cache-Control": commun ? "public, max-age=60, s-maxage=300" : "private, max-age=60" } });

  let filters;
  try {
    filters = parseFilters(req.nextUrl.searchParams.get("f"));
  } catch {
    return NextResponse.json({ error: "Ces filtres ne sont pas valables." }, { status: 400 });
  }
  try {
    const l = layer as TileLayer;
    const wide = isWide(l, zi) ? await withOverview(tileBBox(zi, xi, yi), landCanMatch(filters), async (files) => ({ mvt: await renderWideTile(files, l, zi, xi, yi, filters) })) : null;
    // Département sans fichier de vue large : on se rabat sur les morceaux détaillés, aux zooms où ils suffisent
    if (!wide && isWide(l, zi) && zi < 12) return vide();
    const mvt = wide ? wide.mvt : isExternalLayer(layer)
      ? await renderTile(layer as TileLayer, zi, xi, yi, filters)
      : await withData({ bbox: tileBBox(zi, xi, yi) }, () => renderTile(layer as TileLayer, zi, xi, yi, filters));
    if (!mvt || mvt.length === 0) return vide();
    // `gz=1` : tuile compressée, décompressée par la carte (voir src/lib/map/tile-protocol.ts)
    if (req.nextUrl.searchParams.get("gz")) return new Response(new Uint8Array(gzipSync(mvt, { level: 5 })), { headers: { ...headers, "Content-Type": "application/gzip" } });
    return new Response(new Uint8Array(mvt), { headers });
  } catch (e) {
    if (e instanceof ScopeTooWide || e instanceof HorsZone) return vide();
    if (e instanceof ScopeBusy) return new NextResponse(null, { status: 503, headers: { "Retry-After": "2" } });
    if (isExternalLayer(layer)) {
      console.warn("[reseau]", layer, e instanceof Error ? e.message : e);
      return NextResponse.json({ error: "Enedis ne répond pas pour le moment." }, { status: 502 });
    }
    console.error("tile error", layer, zi, xi, yi, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Un problème est survenu de notre côté. Réessayez dans un instant." }, { status: 500 });
  }
  });
}
