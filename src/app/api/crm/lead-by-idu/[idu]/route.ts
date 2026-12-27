import { route } from "@/lib/server/api";
import { leadByIdu, listNotes, listTasks } from "@/lib/server/crm";

export const runtime = "nodejs";

export const GET = route<{ idu: string }>({}, async ({ params, user }) => {
  const lead = await leadByIdu(user.id, params.idu.toUpperCase());
  return lead ? { lead, notes: await listNotes(user.id, lead.id), tasks: await listTasks(user.id, { leadId: lead.id }) } : { lead: null, notes: [], tasks: [] };
});
