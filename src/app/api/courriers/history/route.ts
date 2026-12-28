import { route } from "@/lib/server/api";
import { appQuery } from "@/lib/server/db";

export const runtime = "nodejs";

export const GET = route({ plan: "avance" }, async ({ req, user }) => {
  const idu = req.nextUrl.searchParams.get("idu");
  const rows = await appQuery<{ id: string; idu: string; recipient: string | null; address: string | null; kind: string; status: string; created_by: string | null; created_at: number; template: string | null }>(
    `select h.id, h.idu, h.recipient, h.address, h.kind, h.status, h.created_by, h.created_at, t.name as template from mailings h left join templates t on t.id = h.template_id
     where h.owner = ? ${idu ? "and h.idu = ?" : ""} order by h.created_at desc limit 200`, idu ? [user.id, idu] : [user.id],
  );
  return { items: rows };
});
