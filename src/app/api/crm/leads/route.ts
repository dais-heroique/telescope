import { z } from "zod";
import { STAGE_KEYS } from "@/lib/crm/types";
import { notFound, route } from "@/lib/server/api";
import { leadByIdu, listLeads, logActivity, newId, ownsContact } from "@/lib/server/crm";
import { run } from "@/lib/server/db";
import { ADRESSE } from "@/lib/server/crm-schema";
import { IDU_RE } from "@/lib/data/parsers";

export const runtime = "nodejs";

export const GET = route({}, async ({ user }) => ({ leads: await listLeads(user.id) }));

const create = z.object({ idu: z.string().regex(IDU_RE), stage: z.enum(STAGE_KEYS).default("a_prospecter"), title: z.string().max(160).optional(), contactId: z.string().max(40).optional(), assignedTo: ADRESSE.optional() });

export const POST = route({ body: create }, async ({ user, body }) => {
  const existing = await leadByIdu(user.id, body.idu);
  if (existing) return { lead: existing, created: false };
  if (body.contactId && !(await ownsContact(user.id, body.contactId))) return notFound();
  const id = newId();
  // Double clic : la parcelle n'est ajoutée qu'une fois
  const r = await run("insert into leads (id, owner, idu, title, stage, contact_id, assigned_to, created_by) values (?,?,?,?,?,?,?,?) on conflict (owner, idu) do nothing", [id, user.id, body.idu, body.title ?? null, body.stage, body.contactId ?? null, body.assignedTo ?? user.email, user.email]);
  if (r.rowsAffected) await logActivity(user.id, "lead", `a ajouté la parcelle ${body.idu} au CRM`, user.email, id);
  return { lead: await leadByIdu(user.id, body.idu), created: r.rowsAffected > 0 };
});
