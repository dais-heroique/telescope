import { createHash, randomBytes, randomUUID } from "node:crypto";
import { appQueryOne, db, ensureSchema, OWNED_TABLES, run } from "./db";
import { hashPassword } from "./password";

export interface Account {
  id: string;
  email: string;
  name: string | null;
  password_hash: string;
  email_verified_at: number | null;
  session_version: number;
  created_at: number;
}
const COLS = "id, email, name, password_hash, email_verified_at, session_version, created_at";

export const accountByEmail = (email: string) => appQueryOne<Account>(`select ${COLS} from accounts where email = ?`, [email]);
export const accountById = (id: string) => appQueryOne<Account>(`select ${COLS} from accounts where id = ?`, [id]);

// Une session est vérifiée à chaque requête (et la carte en fait beaucoup) : 30 s de mémoire évitent d'interroger la base à chaque fois.
// Cette mémoire est propre à chaque instance du serveur : si la version attendue diffère (mot de passe changé via une autre instance), on relit la base.
const seen = new Map<string, { exp: number; a: Account | null }>();
export async function sessionAccount(id: string, version?: unknown): Promise<Account | null> {
  const hit = seen.get(id);
  if (hit && hit.exp > Date.now() && (version === undefined || hit.a?.session_version === version)) return hit.a;
  const a = await accountById(id);
  if (seen.size > 2000) seen.clear();
  seen.set(id, { exp: Date.now() + 30_000, a });
  return a;
}
const forget = (id: string) => seen.delete(id);

/** `null` si l'adresse est déjà prise. */
export async function createAccount(email: string, name: string | null, password: string): Promise<Account | null> {
  const id = randomUUID().replace(/-/g, "");
  const r = await run("insert into accounts (id, email, name, password_hash) values (?,?,?,?) on conflict (email) do nothing", [id, email, name, await hashPassword(password)]);
  if (!r.rowsAffected) return null;
  // Ménage au passage : liens et compteurs périmés
  await db().batch(["delete from account_tokens where expires_at < unixepoch()", "delete from auth_attempts where reset_at < unixepoch()"], "write").catch(() => undefined);
  return accountById(id);
}

/**
 * Nouvelle inscription sur une adresse jamais confirmée : le dernier mot de passe choisi remplace le précédent. Sans cela, quelqu'un qui aurait
 * inscrit l'adresse d'un autre garderait son propre mot de passe sur le compte une fois l'adresse confirmée. Un compte déjà utilisé ne change pas.
 */
export async function reprendreInscription(a: Account, name: string | null, password: string): Promise<Account> {
  const r = await run(
    `update accounts set password_hash = ?, name = ?, session_version = session_version + 1 where id = ? and email_verified_at is null and last_login_at is null
     and not exists (select 1 from subscriptions s where s.account_id = accounts.id)`,
    [await hashPassword(password), name, a.id],
  );
  if (!r.rowsAffected) return a;
  forget(a.id);
  return (await accountById(a.id)) ?? a;
}

export const touchLogin = (id: string) => run("update accounts set last_login_at = unixepoch() where id = ?", [id]).catch(() => undefined);

export async function renameAccount(id: string, name: string | null) {
  await run("update accounts set name = ? where id = ?", [name, id]);
  forget(id);
}

/** Nouveau mot de passe : toutes les sessions ouvertes et tous les liens en attente sont annulés. Renvoie la nouvelle version de session. */
export async function setPassword(id: string, password: string, verified = false): Promise<number> {
  const hash = await hashPassword(password);
  await ensureSchema();
  await db().batch(
    [
      { sql: `update accounts set password_hash = ?, session_version = session_version + 1 ${verified ? ", email_verified_at = coalesce(email_verified_at, unixepoch())" : ""} where id = ?`, args: [hash, id] },
      { sql: "delete from account_tokens where account_id = ?", args: [id] },
    ],
    "write",
  );
  forget(id);
  return (await accountById(id))?.session_version ?? 0;
}

export async function revokeSessions(id: string): Promise<number> {
  await run("update accounts set session_version = session_version + 1 where id = ?", [id]);
  forget(id);
  return (await accountById(id))?.session_version ?? 0;
}

/** Supprime le compte et toutes ses données (CRM, courriers, réglages). */
export async function deleteAccount(id: string) {
  await ensureSchema();
  await db().batch(
    [...OWNED_TABLES.map((t) => ({ sql: `delete from ${t} where owner = ?`, args: [id] })), { sql: "delete from account_tokens where account_id = ?", args: [id] }, { sql: "delete from subscriptions where account_id = ?", args: [id] }, { sql: "delete from account_departements where account_id = ?", args: [id] }, { sql: "delete from accounts where id = ?", args: [id] }],
    "write",
  );
  forget(id);
}

const hashToken = (t: string) => createHash("sha256").update(t).digest("base64url");
type Purpose = "verify" | "reset";

/** Jeton à usage unique envoyé par e-mail ; un nouveau lien annule le précédent. */
export async function createToken(accountId: string, purpose: Purpose, ttlSec: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await ensureSchema();
  await db().batch(
    [
      { sql: "delete from account_tokens where account_id = ? and purpose = ?", args: [accountId, purpose] },
      { sql: "insert into account_tokens (hash, account_id, purpose, expires_at) values (?,?,?, unixepoch() + ?)", args: [hashToken(token), accountId, purpose, ttlSec] },
    ],
    "write",
  );
  return token;
}

/** Consomme le jeton (une seule fois) → compte, ou `null` s'il est inconnu, déjà utilisé ou expiré. */
export async function consumeToken(token: string, purpose: Purpose): Promise<Account | null> {
  const r = await appQueryOne<{ account_id: string }>("delete from account_tokens where hash = ? and purpose = ? and expires_at > unixepoch() returning account_id", [hashToken(token), purpose]);
  return r ? accountById(r.account_id) : null;
}

export async function markVerified(id: string) {
  await run("update accounts set email_verified_at = coalesce(email_verified_at, unixepoch()) where id = ?", [id]);
  forget(id);
}
