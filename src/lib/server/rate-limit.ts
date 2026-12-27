import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { appQueryOne, run } from "./db";

const mem = new Map<string, { n: number; reset: number }>();

export const ipOf = (req: NextRequest) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "?";

const keyOf = (bucket: string, who: string) => `${bucket}:${createHash("sha256").update(`${process.env.AUTH_SECRET ?? ""}:${who}`).digest("base64url").slice(0, 32)}`;

/**
 * Compte un essai ; `false` quand la limite est dépassée. Compteur commun à toutes les instances (base), mémoire locale si la base
 * refuse l'écriture. Adresses IP et e-mails n'y figurent que sous forme d'empreinte.
 */
export async function allow(bucket: string, who: string, max: number, windowSec: number): Promise<boolean> {
  const key = keyOf(bucket, who);
  const now = Math.floor(Date.now() / 1000);
  try {
    const r = await appQueryOne<{ n: number }>(
      `insert into auth_attempts (key, n, reset_at) values (?, 1, ?) on conflict (key) do update set
         n = case when reset_at <= ? then 1 else n + 1 end, reset_at = case when reset_at <= ? then excluded.reset_at else reset_at end returning n`,
      [key, now + windowSec, now, now],
    );
    return Number(r?.n ?? 1) <= max;
  } catch {
    const m = mem.get(key);
    const cur = m && m.reset > now ? { n: m.n + 1, reset: m.reset } : { n: 1, reset: now + windowSec };
    mem.set(key, cur);
    if (mem.size > 5000) mem.clear();
    return cur.n <= max;
  }
}

/** Remet le compteur à zéro après une réussite. */
export async function clear(bucket: string, who: string) {
  const key = keyOf(bucket, who);
  mem.delete(key);
  await run("delete from auth_attempts where key = ?", [key]).catch(() => undefined);
}
