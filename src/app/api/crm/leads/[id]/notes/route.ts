import { z } from "zod";
import { notFound, route } from "@/lib/server/api";
import { listNotes, logActivity, newId, ownsLead } from "@/lib/server/crm";
import { run } from "@/lib/server/db";

export const runtime = "nodejs";

export const GET = route<{ id: string }>({}, async ({ params, user }) => ({ notes: await listNotes(user.id, params.id) }));

const body = z.object({ body: z.string().trim().min(1).max(4000) });
export const POST = route<{ id: string }, z.infer<typeof body>>({ body }, async ({ params, user, body }) => {
  if (!(await ownsLead(user.id, params.id))) return notFound();
  await run("insert into notes (id, owner, lead_id, body, author) values (?,?,?,?,?)", [newId(), user.id, params.id, body.body, user.email]);
  await run("update leads set updated_at = unixepoch() where id = ? and owner = ?", [params.id, user.id]);
  await logActivity(user.id, "note", `a ajouté une note : ${body.body.slice(0, 80)}`, user.email, params.id);
  return { notes: await listNotes(user.id, params.id) };
});
