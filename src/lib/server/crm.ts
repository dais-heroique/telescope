import { randomUUID } from "node:crypto";
import type { Activity, Contact, Lead, Note, Sector, StageKey, Task } from "@/lib/crm/types";
import { appQuery, appQueryOne, query, run } from "./db";
import { enLots, withData } from "./shards";

/** Toutes les fonctions prennent d'abord le propriétaire des données (identifiant du compte) et ne renvoient que ses lignes. */
export const newId = () => randomUUID().replace(/-/g, "").slice(0, 16);

export async function logActivity(owner: string, kind: string, text: string, author: string, leadId: string | null = null) {
  await run("insert into activity (owner, lead_id, kind, text, author) values (?, ?, ?, ?, ?)", [owner, leadId, kind, text, author]);
}

/** Le lead / le contact visé appartient-il bien à ce compte ? */
export const ownsLead = async (owner: string, id: string) => Boolean(await appQueryOne("select 1 from leads where id = ? and owner = ?", [id, owner]));
export const ownsContact = async (owner: string, id: string) => Boolean(await appQueryOne("select 1 from contacts where id = ? and owner = ?", [id, owner]));

type LeadRow = {
  id: string; idu: string; title: string | null; stage: StageKey; contact_id: string | null; contact_name: string | null; assigned_to: string | null;
  value: number | null; updated_at: number; adresse: string | null; score: number | null; contenance: number | null; lon: number | null; lat: number | null; nb_tasks: number;
};
const LEAD_SELECT = `select l.id, l.idu, l.title, l.stage, l.contact_id, c.name as contact_name, l.assigned_to, l.value, l.updated_at,
    null as adresse, null as score, null as contenance, null as lon, null as lat, (select count(*) from tasks t where t.lead_id = l.id and t.done = 0) as nb_tasks
  from leads l left join contacts c on c.id = l.contact_id`;

/** Complète les leads avec les infos parcelle (base de données en lecture seule, distincte de la base applicative). */
async function withParcels(rows: LeadRow[]): Promise<LeadRow[]> {
  const idus = [...new Set(rows.map((r) => r.idu))];
  if (!idus.length) return rows;
  const found = new Map<string, Pick<LeadRow, "adresse" | "score" | "contenance" | "lon" | "lat">>();
  const fin = Date.now() + 15_000;
  try {
    // Parcelles dispersées : lues par petits lots, sans jamais faire attendre le CRM trop longtemps
    for (const lot of await enLots(idus)) {
      if (Date.now() > fin) break;
      await withData({ idus: lot }, async () => {
        for (let i = 0; i < lot.length; i += 400) {
          const chunk = lot.slice(i, i + 400);
          for (const p of await query<{ idu: string } & Pick<LeadRow, "adresse" | "score" | "contenance" | "lon" | "lat">>(
            `select idu, adresse, score, contenance, lon, lat from parcelles where idu in (${chunk.map(() => "?").join(",")})`, chunk,
          )) found.set(p.idu, p);
        }
      });
    }
  } catch (e) {
    console.warn("[crm] parcelles illisibles :", e instanceof Error ? e.message : e); // le CRM reste utilisable sans leurs adresses
  }
  return rows.map((r) => ({ ...r, ...(found.get(r.idu) ?? {}) }));
}
const toLead = (r: LeadRow): Lead => ({
  id: r.id, idu: r.idu, title: r.title, stage: r.stage, contactId: r.contact_id, contactName: r.contact_name, assignedTo: r.assigned_to, value: r.value,
  updatedAt: r.updated_at, adresse: r.adresse, score: r.score, contenance: r.contenance, lon: r.lon, lat: r.lat, nbTasks: Number(r.nb_tasks),
});

export async function listLeads(owner: string): Promise<Lead[]> {
  const rows = await appQuery<LeadRow>(`${LEAD_SELECT} where l.owner = ? order by l.sort, l.updated_at desc`, [owner]);
  return (await withParcels(rows)).map(toLead);
}

export async function leadByIdu(owner: string, idu: string): Promise<Lead | null> {
  const r = await appQueryOne<LeadRow>(`${LEAD_SELECT} where l.owner = ? and l.idu = ?`, [owner, idu]);
  return r ? toLead((await withParcels([r]))[0]!) : null;
}

export async function listTasks(owner: string, opts: { assignedTo?: string; done?: boolean; leadId?: string } = {}): Promise<Task[]> {
  const where = ["t.owner = ?"];
  const args: (string | number)[] = [owner];
  if (opts.assignedTo) { where.push("t.assigned_to = ?"); args.push(opts.assignedTo); }
  if (opts.done !== undefined) { where.push("t.done = ?"); args.push(opts.done ? 1 : 0); }
  if (opts.leadId) { where.push("t.lead_id = ?"); args.push(opts.leadId); }
  const rows = await appQuery<{ id: string; lead_id: string | null; lead_title: string | null; idu: string | null; title: string; due_at: string | null; done: number; assigned_to: string | null }>(
    `select t.id, t.lead_id, l.title as lead_title, l.idu, t.title, t.due_at, t.done, t.assigned_to from tasks t left join leads l on l.id = t.lead_id
     where ${where.join(" and ")} order by t.done, t.due_at is null, t.due_at limit 500`, args,
  );
  return rows.map((r) => ({ id: r.id, leadId: r.lead_id, leadTitle: r.lead_title, leadIdu: r.idu, title: r.title, dueAt: r.due_at, done: Boolean(r.done), assignedTo: r.assigned_to }));
}

export async function listNotes(owner: string, leadId: string): Promise<Note[]> {
  const rows = await appQuery<{ id: string; body: string; author: string | null; created_at: number }>("select id, body, author, created_at from notes where owner = ? and lead_id = ? order by created_at desc", [owner, leadId]);
  return rows.map((r) => ({ id: r.id, body: r.body, author: r.author, createdAt: r.created_at }));
}

export async function listContacts(owner: string): Promise<Contact[]> {
  const rows = await appQuery<{ id: string; name: string; kind: string; email: string | null; phone: string | null; address: string | null; notes: string | null; n: number }>(
    "select c.id, c.name, c.kind, c.email, c.phone, c.address, c.notes, (select count(*) from leads l where l.contact_id = c.id) as n from contacts c where c.owner = ? order by c.name", [owner],
  );
  return rows.map((r) => ({ id: r.id, name: r.name, kind: r.kind, email: r.email, phone: r.phone, address: r.address, notes: r.notes, nbLeads: Number(r.n) }));
}

export async function listSectors(owner: string): Promise<Sector[]> {
  const rows = await appQuery<{ id: string; name: string; polygon: string; assigned_to: string | null; color: string }>("select id, name, polygon, assigned_to, color from sectors where owner = ? order by name", [owner]);
  return rows.map((r) => ({ id: r.id, name: r.name, polygon: JSON.parse(r.polygon), assignedTo: r.assigned_to, color: r.color }));
}

export async function recentActivity(owner: string, limit = 30): Promise<Activity[]> {
  const rows = await appQuery<{ id: number; lead_id: string | null; kind: string; text: string; author: string | null; at: number }>("select id, lead_id, kind, text, author, at from activity where owner = ? order by at desc, id desc limit ?", [owner, limit]);
  return rows.map((r) => ({ id: r.id, leadId: r.lead_id, kind: r.kind, text: r.text, author: r.author, at: r.at }));
}

export async function dashboard(owner: string) {
  const byStage = await appQuery<{ stage: string; n: number }>("select stage, count(*) n from leads where owner = ? group by stage", [owner]);
  const byAgent = await appQuery<{ assigned_to: string | null; n: number; won: number }>("select assigned_to, count(*) n, sum(stage = 'vendu') won from leads where owner = ? group by assigned_to", [owner]);
  const tasks = await appQueryOne<{ open: number; overdue: number }>("select sum(done = 0) open, sum(done = 0 and due_at is not null and due_at < date('now')) overdue from tasks where owner = ?", [owner]);
  return {
    byStage: Object.fromEntries(byStage.map((r) => [r.stage, Number(r.n)])),
    byAgent: byAgent.map((r) => ({ agent: r.assigned_to, leads: Number(r.n), won: Number(r.won ?? 0) })),
    tasks: { open: Number(tasks?.open ?? 0), overdue: Number(tasks?.overdue ?? 0) },
    activity: await recentActivity(owner, 25),
  };
}
