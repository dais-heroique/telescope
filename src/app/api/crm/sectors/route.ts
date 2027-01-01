import { z } from "zod";
import { route } from "@/lib/server/api";
import { listSectors, logActivity, newId } from "@/lib/server/crm";
import { ADRESSE } from "@/lib/server/crm-schema";
import { run } from "@/lib/server/db";

export const runtime = "nodejs";

export const GET = route({}, async ({ user }) => ({ sectors: await listSectors(user.id) }));

const ring = z.array(z.tuple([z.number(), z.number()])).min(4).max(2000);
const body = z.object({ name: z.string().trim().min(1).max(80), polygon: z.object({ type: z.literal("Polygon"), coordinates: z.array(ring).min(1).max(4) }), assignedTo: ADRESSE.nullable().optional(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional() });
export const POST = route({ body }, async ({ user, body }) => {
  await run("insert into sectors (id, owner, name, polygon, assigned_to, color, created_by) values (?,?,?,?,?,?,?)", [newId(), user.id, body.name, JSON.stringify(body.polygon), body.assignedTo ?? null, body.color ?? "#0c8250", user.email]);
  await logActivity(user.id, "sector", `a créé le secteur « ${body.name} »`, user.email);
  return { ok: true };
});
