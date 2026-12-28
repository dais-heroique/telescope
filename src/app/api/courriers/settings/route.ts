import { z } from "zod";
import { route } from "@/lib/server/api";
import { getSettings, saveSettings } from "@/lib/server/letters";

export const runtime = "nodejs";

export const GET = route({ plan: "avance" }, async ({ user }) => ({ settings: await getSettings(user.id) }));

const body = z.object({
  agence: z.string().max(120), agent: z.string().max(120), signature: z.string().max(600), expediteur: z.string().max(400),
  logo: z.string().regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/).max(420_000).nullable(),
});
export const PUT = route({ plan: "avance", body }, async ({ user, body }) => {
  await saveSettings(user.id, body);
  return { ok: true };
});
