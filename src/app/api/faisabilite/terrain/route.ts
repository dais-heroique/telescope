import { route } from "@/lib/server/api";
import { fail } from "@/lib/server/auth-route";
import { ErreurEtude } from "@/lib/server/faisabilite";
import { lireTerrain, parcelleA } from "@/lib/server/faisabilite/donnees";
import { MAX_PARCELLES } from "@/lib/faisabilite/types";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Aperçu du terrain choisi et de ses voisines : /api/faisabilite/terrain?idus=a,b ou ?lon=&lat= (la parcelle à cet endroit) */
export const GET = route({ plan: "ultime" }, async ({ req }) => {
  const lon = Number(req.nextUrl.searchParams.get("lon")), lat = Number(req.nextUrl.searchParams.get("lat"));
  const idus = lon && lat ? await parcelleA(lon, lat) : (req.nextUrl.searchParams.get("idus") ?? "").toUpperCase().split(",").filter((i) => /^[0-9AB]{5}[0-9]{3}[0-9A-Z]{2}[0-9]{4}$/.test(i)).slice(0, MAX_PARCELLES);
  if (!idus.length) return fail(400, lon && lat ? "Aucune parcelle trouvée à cette adresse. Essayez avec la référence cadastrale." : "Choisissez au moins une parcelle.");
  try {
    const { terrain, commune } = await lireTerrain(idus);
    return { terrain, commune };
  } catch (e) {
    if (e instanceof ErreurEtude) return fail(400, e.message);
    throw e;
  }
});
