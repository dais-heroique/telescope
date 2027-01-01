import { z } from "zod";
import { route } from "@/lib/server/api";
import { run } from "@/lib/server/db";

export const runtime = "nodejs";

const body = z.object({ name: z.string().trim().min(1).max(100), subject: z.string().max(200).nullable().optional(), body: z.string().min(1).max(8000) });
export const PUT = route<{ id: string }, z.infer<typeof body>>({ plan: "avance", body }, async ({ params, user, body }) => {
  await run("update templates set name = ?, subject = ?, body = ?, updated_at = unixepoch() where id = ? and owner = ?", [body.name, body.subject ?? null, body.body, params.id, user.id]);
  return { ok: true };
});
export const DELETE = route<{ id: string }>({ plan: "avance" }, async ({ params, user }) => {
  await run("delete from templates where id = ? and owner = ?", [params.id, user.id]);
  return { ok: true };
});
