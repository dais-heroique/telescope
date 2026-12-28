import { z } from "zod";
import { addressKey } from "@/lib/mail/render";
import { route } from "@/lib/server/api";
import { appQuery, run } from "@/lib/server/db";

export const runtime = "nodejs";

export const GET = route({ plan: "avance" }, async ({ user }) => ({ items: await appQuery<{ key: string; address: string; reason: string | null; created_at: number }>("select key, address, reason, created_at from oppositions where owner = ? order by created_at desc", [user.id]) }));

const body = z.object({ address: z.string().trim().min(5).max(300), reason: z.string().max(300).optional() });
export const POST = route({ plan: "avance", body }, async ({ user, body }) => {
  await run("insert into oppositions (owner, key, address, reason, created_by) values (?,?,?,?,?) on conflict (owner, key) do nothing", [user.id, addressKey(body.address), body.address, body.reason ?? null, user.email]);
  return { ok: true };
});

export const DELETE = route({ plan: "avance" }, async ({ req, user }) => {
  const key = req.nextUrl.searchParams.get("key");
  if (key) await run("delete from oppositions where owner = ? and key = ?", [user.id, key]);
  return { ok: true };
});
