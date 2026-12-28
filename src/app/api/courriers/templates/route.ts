import { z } from "zod";
import { DEFAULT_TEMPLATE } from "@/lib/mail/render";
import { route } from "@/lib/server/api";
import { newId } from "@/lib/server/crm";
import { appQuery, run } from "@/lib/server/db";

export const runtime = "nodejs";

export const GET = route({ plan: "avance" }, async ({ user }) => {
  let rows = await appQuery<{ id: string; name: string; subject: string | null; body: string }>("select id, name, subject, body from templates where owner = ? order by name", [user.id]);
  if (!rows.length) {
    await run("insert into templates (id, owner, name, subject, body, created_by) values (?,?,?,?,?,?)", [newId(), user.id, DEFAULT_TEMPLATE.name, DEFAULT_TEMPLATE.subject, DEFAULT_TEMPLATE.body, user.email]);
    rows = await appQuery("select id, name, subject, body from templates where owner = ? order by name", [user.id]);
  }
  return { templates: rows };
});

const body = z.object({ name: z.string().trim().min(1).max(100), subject: z.string().max(200).nullable().optional(), body: z.string().min(1).max(8000) });
export const POST = route({ plan: "avance", body }, async ({ user, body }) => {
  const id = newId();
  await run("insert into templates (id, owner, name, subject, body, created_by) values (?,?,?,?,?,?)", [id, user.id, body.name, body.subject ?? null, body.body, user.email]);
  return { id };
});
