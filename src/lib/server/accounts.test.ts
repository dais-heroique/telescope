import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { beforeAll, describe, expect, it } from "vitest";

const file = `file:${join(mkdtempSync(join(tmpdir(), "conforva-")), "app.db")}`;
process.env.TURSO_DATABASE_URL = file;
process.env.AUTH_SECRET = "test-secret-test-secret-test-secret";

let A: typeof import("./accounts"), C: typeof import("./crm"), D: typeof import("./db"), P: typeof import("./password"), L: typeof import("./rate-limit");

beforeAll(async () => {
  // Base d'avant les comptes : un contact commun et un réglage d'agence
  const old = createClient({ url: file });
  await old.executeMultiple(`
    create table settings (key text primary key, value text not null);
    insert into settings values ('agency', '{"agence":"Ancienne"}');
    create table crm_contacts (id text primary key, name text not null, kind text, email text, phone text, address text, notes text, created_by text, created_at integer);
    insert into crm_contacts values ('c1','Ancien contact','autre',null,null,null,null,'acces@vigie',1);`);
  old.close();
  [A, C, D, P, L] = await Promise.all([import("./accounts"), import("./crm"), import("./db"), import("./password"), import("./rate-limit")]);
});

describe("comptes", () => {
  it("reprend une seule fois les données communes d'avant, sans toucher aux anciennes tables", async () => {
    expect((await C.listContacts("acces@vigie")).map((c) => c.name)).toEqual(["Ancien contact"]);
    await D.run("delete from contacts where id = 'c1'");
    globalThis.__conforvaSchema = undefined;
    expect(await C.listContacts("acces@vigie")).toEqual([]);
    expect(await D.appQuery("select id from crm_contacts")).toHaveLength(1);
    expect(await D.appQuery("select value from agencies where owner = 'acces@vigie'")).toHaveLength(1);
  });

  it("crée un compte, refuse les doublons et ne garde pas le mot de passe", async () => {
    const a = (await A.createAccount("a@exemple.fr", "A", "trois chats bleus"))!;
    expect(a.password_hash).not.toContain("chats");
    expect(await P.checkPassword("trois chats bleus", a.password_hash)).toBe(true);
    expect(await P.checkPassword("trois chats verts", a.password_hash)).toBe(false);
    expect(await P.checkPassword("compte inexistant", null)).toBe(false);
    expect(await A.createAccount("a@exemple.fr", null, "autre mot de passe")).toBeNull();
  });

  it("réinscription sur une adresse jamais confirmée : le dernier mot de passe compte, sauf si le compte a déjà servi", async () => {
    const c = (await A.createAccount("c@exemple.fr", "Intrus", "mot de passe intrus"))!;
    const repris = await A.reprendreInscription(c, "Vraie personne", "six lapins blancs");
    expect(repris).toMatchObject({ id: c.id, name: "Vraie personne", session_version: 2 });
    expect(await P.checkPassword("six lapins blancs", repris.password_hash)).toBe(true);
    await A.touchLogin(c.id);
    expect((await A.reprendreInscription(repris, null, "sept renards roux")).password_hash).toBe(repris.password_hash);
    await A.deleteAccount(c.id);
  });

  it("sépare les données de deux comptes, même sur la même parcelle", async () => {
    const [a, b] = [(await A.accountByEmail("a@exemple.fr"))!, (await A.createAccount("b@exemple.fr", null, "quatre chiens gris"))!];
    for (const [u, id] of [[a, "la"], [b, "lb"]] as const) await D.run("insert into leads (id, owner, idu) values (?,?,?)", [id, u.id, "74010000BY0129"]);
    await D.run("insert into notes (id, owner, lead_id, body) values ('n1', ?, 'la', 'secret')", [a.id]);
    expect(await C.ownsLead(b.id, "la")).toBe(false);
    expect(await C.listNotes(b.id, "la")).toEqual([]);
    expect((await C.leadByIdu(b.id, "74010000BY0129"))?.id).toBe("lb");
    expect((await C.listLeads(a.id)).map((l) => l.id)).toEqual(["la"]);
  });

  it("jeton : une seule utilisation, un seul usage, et changer de mot de passe annule les sessions", async () => {
    const a = (await A.accountByEmail("a@exemple.fr"))!;
    const t = await A.createToken(a.id, "reset", 60);
    expect(await A.consumeToken(t, "verify")).toBeNull();
    expect((await A.consumeToken(t, "reset"))?.id).toBe(a.id);
    expect(await A.consumeToken(t, "reset")).toBeNull();
    expect(await A.consumeToken(await A.createToken(a.id, "reset", -1), "reset")).toBeNull();
    expect((await A.sessionAccount(a.id))?.session_version).toBe(1);
    expect(await A.setPassword(a.id, "cinq oiseaux rouges")).toBe(2);
    expect((await A.sessionAccount(a.id))?.session_version).toBe(2);
  });

  it("mot de passe changé par une autre instance : la nouvelle session est reconnue malgré la mémoire locale", async () => {
    const a = (await A.accountByEmail("a@exemple.fr"))!;
    await A.sessionAccount(a.id); // en mémoire : version actuelle
    await D.run("update accounts set session_version = session_version + 1 where id = ?", [a.id]);
    expect((await A.sessionAccount(a.id))?.session_version).toBe(a.session_version);
    expect((await A.sessionAccount(a.id, a.session_version + 1))?.session_version).toBe(a.session_version + 1);
  });

  it("supprimer un compte efface ses données et pas celles des autres", async () => {
    const [a, b] = [(await A.accountByEmail("a@exemple.fr"))!, (await A.accountByEmail("b@exemple.fr"))!];
    await A.deleteAccount(a.id);
    expect(await A.accountByEmail("a@exemple.fr")).toBeNull();
    expect(await A.sessionAccount(a.id)).toBeNull();
    for (const t of D.OWNED_TABLES) expect(await D.appQuery(`select 1 from ${t} where owner = ?`, [a.id])).toHaveLength(0);
    expect(await C.listLeads(b.id)).toHaveLength(1);
  });

  it("limite les essais puis repart de zéro après une réussite", async () => {
    const r = [];
    for (let i = 0; i < 4; i++) r.push(await L.allow("t", "x", 3, 60));
    expect(r).toEqual([true, true, true, false]);
    expect(await L.allow("t", "y", 3, 60)).toBe(true);
    await L.clear("t", "x");
    expect(await L.allow("t", "x", 3, 60)).toBe(true);
  });

  it("toutes les tables à propriétaire sont couvertes par la suppression", async () => {
    const tables = await D.appQuery<{ name: string }>("select m.name from sqlite_master m where m.type = 'table' and exists (select 1 from pragma_table_info(m.name) where name = 'owner')");
    expect(tables.map((t) => t.name).sort()).toEqual([...D.OWNED_TABLES].sort());
  });
});
