import { normalizeLibsqlUrl } from "@/lib/libsql-url";
import { scopedClient } from "./shards";
import { createClient, type Client, type InValue } from "@libsql/client";

declare global {
  var __conforvaApp: Client | undefined;
  var __conforvaSchema: Promise<void> | undefined;
}

/**
 * Deux bases :
 *  - « application » (utilisateurs, CRM, courriers, cache) : libSQL/Turso en production, fichier SQLite en local. Peu d'écritures.
 *  - « données » (parcelles, ventes, DPE…) : lecture seule, par morceaux téléchargés à la demande depuis les releases GitHub
 *    (shards.ts) → aucune écriture ni lecture Turso, aucun quota. En local sans DATA_SHARDS_DIR : la base complète .data/vigie.db.
 */
export function db(): Client {
  globalThis.__conforvaApp ??= createClient({
    url: normalizeLibsqlUrl(process.env.TURSO_DATABASE_URL),
    authToken: process.env.TURSO_AUTH_TOKEN || undefined,
  });
  return globalThis.__conforvaApp;
}

/**
 * Base de données « données » hors portée de morceaux (withData) : base locale en développement, Turso en repli.
 * En production les données sont lues par morceaux depuis les releases GitHub (voir shards.ts).
 */
export async function dataDb(): Promise<Client> {
  return db();
}

export type Row = Record<string, unknown>;

const toRows = <T,>(r: { columns: string[]; rows: ArrayLike<unknown>[] }): T[] =>
  r.rows.map((row) => {
    const o: Row = {};
    r.columns.forEach((c, i) => (o[c] = row[i]));
    return o as T;
  });

/** SELECT sur les données importées (lecture seule) → tableau d'objets. */
export async function query<T = Row>(sql: string, args: InValue[] = []): Promise<T[]> {
  // Portée « morceaux » (withData) si active, sinon base embarquée / locale
  const client = scopedClient() ?? (await dataDb());
  return toRows<T>(await client.execute({ sql, args }));
}

export async function queryOne<T = Row>(sql: string, args: InValue[] = []): Promise<T | null> {
  return (await query<T>(sql, args))[0] ?? null;
}

/** SELECT sur les tables applicatives (utilisateurs, CRM, courriers, cache). */
export async function appQuery<T = Row>(sql: string, args: InValue[] = []): Promise<T[]> {
  await ensureSchema();
  return toRows<T>(await db().execute({ sql, args }));
}

export async function appQueryOne<T = Row>(sql: string, args: InValue[] = []): Promise<T | null> {
  return (await appQuery<T>(sql, args))[0] ?? null;
}

/** Écriture sur les tables applicatives. */
export async function run(sql: string, args: InValue[] = []) {
  await ensureSchema();
  return db().execute({ sql, args });
}

/** Les écritures sont-elles refusées par la base (quota Turso atteint) ? */
export const isWriteBlocked = (e: unknown) => /block|forbidden|quota|upgrade/i.test(e instanceof Error ? e.message : String(e));

/**
 * Tables applicatives. Toutes les données de travail (CRM, courriers) portent un propriétaire (« owner » = identifiant du compte) :
 * chaque requête DOIT filtrer dessus. « acces@vigie » est l'espace commun ouvert par le code d'accès.
 */
const APP_SCHEMA = `
create table if not exists settings (key text primary key, value text not null);

create table if not exists accounts (
  id text primary key, email text not null unique, name text, password_hash text not null, email_verified_at integer,
  session_version integer not null default 1, created_at integer not null default (unixepoch()), last_login_at integer
);
-- Liens envoyés par e-mail (confirmation, mot de passe oublié) : seule l'empreinte du jeton est conservée
create table if not exists account_tokens (
  hash text primary key, account_id text not null references accounts(id) on delete cascade, purpose text not null, expires_at integer not null
);
create index if not exists account_tokens_account on account_tokens (account_id, purpose);
-- Abonnements : copie de l'état connu chez Stripe
create table if not exists subscriptions (
  account_id text primary key, customer_id text not null, subscription_id text, plan text, status text, period_end integer,
  cancel_at_end integer not null default 0, checked_at integer not null default 0
);
create index if not exists subscriptions_customer on subscriptions (customer_id);
-- Départements choisis, pour les offres qui ne couvrent pas toute la France
create table if not exists account_departements (
  account_id text not null, dep text not null, chosen_at integer not null default (unixepoch()), primary key (account_id, dep)
);
-- Limitation des essais de connexion, commune à toutes les instances du serveur
create table if not exists auth_attempts (key text primary key, n integer not null, reset_at integer not null);

create table if not exists contacts (
  id text primary key, owner text not null, name text not null, kind text not null default 'proprietaire', email text, phone text, address text, notes text,
  created_by text, created_at integer not null default (unixepoch())
);
create index if not exists contacts_owner on contacts (owner, name);
create table if not exists leads (
  id text primary key, owner text not null, idu text not null, title text, stage text not null default 'a_prospecter', contact_id text references contacts(id) on delete set null,
  assigned_to text, value real, sort integer not null default 0, created_by text, created_at integer not null default (unixepoch()), updated_at integer not null default (unixepoch()),
  unique (owner, idu)
);
create index if not exists leads_stage on leads (owner, stage, sort);
create table if not exists tasks (
  id text primary key, owner text not null, lead_id text references leads(id) on delete cascade, title text not null, due_at text, done integer not null default 0,
  assigned_to text, created_by text, created_at integer not null default (unixepoch())
);
create index if not exists tasks_due on tasks (owner, done, due_at);
create table if not exists notes (
  id text primary key, owner text not null, lead_id text not null references leads(id) on delete cascade, body text not null, author text, created_at integer not null default (unixepoch())
);
create index if not exists notes_lead on notes (lead_id, created_at desc);
create table if not exists activity (
  id integer primary key autoincrement, owner text not null, lead_id text, kind text not null, text text not null, author text, at integer not null default (unixepoch())
);
create index if not exists activity_at on activity (owner, at desc);
create table if not exists sectors (
  id text primary key, owner text not null, name text not null, polygon text not null, assigned_to text, color text not null default '#0c8250', created_by text, created_at integer not null default (unixepoch())
);
create index if not exists sectors_owner on sectors (owner, name);
create table if not exists templates (
  id text primary key, owner text not null, name text not null, subject text, body text not null, created_by text, updated_at integer not null default (unixepoch())
);
create index if not exists templates_owner on templates (owner, name);
create table if not exists mailings (
  id text primary key, owner text not null, batch_id text, idu text not null, template_id text, recipient text, address text, kind text not null, status text not null default 'generated',
  created_by text, created_at integer not null default (unixepoch())
);
create index if not exists mailings_owner on mailings (owner, created_at desc);
create table if not exists oppositions (
  owner text not null, key text not null, address text not null, reason text, created_by text, created_at integer not null default (unixepoch()), primary key (owner, key)
);
create table if not exists agencies (owner text primary key, value text not null);
-- Études de faisabilité : « donnees » et « resultat » sont du JSON
create table if not exists faisabilites (
  id text primary key, owner text not null, titre text not null, programme text not null, statut text not null default 'en_cours', etape text, erreur text,
  donnees text, resultat text, created_at integer not null default (unixepoch()), updated_at integer not null default (unixepoch())
);
create index if not exists faisabilites_owner on faisabilites (owner, created_at desc);
`;

/** Tables portant des données d'un compte, dans l'ordre de suppression. */
export const OWNED_TABLES = ["notes", "tasks", "leads", "contacts", "activity", "sectors", "templates", "mailings", "oppositions", "agencies", "faisabilites"] as const;

/**
 * Avant les comptes, les données étaient communes (tables ci-dessous, sans propriétaire). Elles sont recopiées une seule fois dans l'espace
 * du code d'accès ; les anciennes tables ne sont ni modifiées ni supprimées.
 */
const LEGACY: Record<string, [string, string]> = {
  crm_contacts: ["contacts", "id, name, kind, email, phone, address, notes, created_by, created_at"],
  crm_leads: ["leads", "id, idu, title, stage, contact_id, assigned_to, value, sort, created_by, created_at, updated_at"],
  crm_tasks: ["tasks", "id, lead_id, title, due_at, done, assigned_to, created_by, created_at"],
  crm_notes: ["notes", "id, lead_id, body, author, created_at"],
  crm_activity: ["activity", "id, lead_id, kind, text, author, at"],
  crm_sectors: ["sectors", "id, name, polygon, assigned_to, color, created_by, created_at"],
  letter_templates: ["templates", "id, name, subject, body, created_by, updated_at"],
  mail_history: ["mailings", "id, batch_id, idu, template_id, recipient, address, kind, status, created_by, created_at"],
  opposition: ["oppositions", "key, address, reason, created_by, created_at"],
};
const LEGACY_OWNER = "acces@vigie";
const COPIED = "schema:comptes";

export function ensureSchema(): Promise<void> {
  globalThis.__conforvaSchema ??= (async () => {
    // Lecture seule d'abord : si tout existe déjà, aucune écriture n'est tentée
    // (une base dont les écritures sont bloquées doit rester consultable).
    const have = await db().execute("select name from sqlite_master where type='table'");
    const names = new Set(have.rows.map((r) => String(r[0])));
    const wanted = [...APP_SCHEMA.matchAll(/create table if not exists (\w+)/g)].map((m) => m[1]!);
    const copied = names.has("settings") && (await db().execute({ sql: "select 1 from settings where key = ?", args: [COPIED] })).rows.length > 0;
    if (copied && wanted.every((n) => names.has(n))) return;
    await db().executeMultiple(APP_SCHEMA);
    if (copied) return;
    const once = `not exists (select 1 from settings where key = '${COPIED}')`;
    await db().batch(
      [
        ...Object.entries(LEGACY).filter(([old]) => names.has(old)).map(([old, [to, cols]]) => `insert or ignore into ${to} (owner, ${cols}) select '${LEGACY_OWNER}', ${cols} from ${old} where ${once}`),
        `insert or ignore into agencies (owner, value) select '${LEGACY_OWNER}', value from settings where key = 'agency' and ${once}`,
        `insert or ignore into settings (key, value) values ('${COPIED}', '1')`,
      ],
      "write",
    );
  })().catch((e) => {
    globalThis.__conforvaSchema = undefined;
    throw e;
  });
  return globalThis.__conforvaSchema;
}

/** Une source de données importée est-elle présente dans la base ? */
export async function hasTable(name: string): Promise<boolean> {
  const r = await queryOne<{ n: number }>("select count(*) n from sqlite_master where type='table' and name = ?", [name]);
  return (r?.n ?? 0) > 0;
}
