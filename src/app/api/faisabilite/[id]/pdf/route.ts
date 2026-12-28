import { notFound, route } from "@/lib/server/api";
import { lireEtude } from "@/lib/server/faisabilite";
import { renderFaisabilitePdf } from "@/lib/server/faisabilite/pdf";
import { getSettings } from "@/lib/server/letters";

export const runtime = "nodejs";
export const maxDuration = 60;

export const GET = route<{ id: string }>({ plan: "ultime" }, async ({ user, params }) => {
  const e = await lireEtude(user.id, params.id);
  if (!e?.resultat || !e.donnees) return notFound();
  const pdf = await renderFaisabilitePdf(e, await getSettings(user.id));
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="faisabilite-${e.donnees.terrain.parcelles[0]!.idu}.pdf"` } });
});
