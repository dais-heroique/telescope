import { createHmac } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { couvre, PLANS } from "@/config/offres";
import { fauxStripe } from "../../../e2e/faux-stripe.mjs";

const SITE = "https://conforva.test";
type Faux = { url: string; etat: { abos: Map<string, { id: string; status: string; customer: string; cancel_at_period_end: boolean; items: { data: { price: unknown }[] } }>; clients: Map<string, unknown>; pages: Map<string, { status: string; type: string; essai: string | null }>; panne: boolean; appels: string[]; tarifs: Map<string, { unit_amount: number; product: { name: string }; metadata: { offre: string } }> }; page: (url: string) => string | null; fermer: () => void };
let F: Faux, S: typeof import("./stripe"), B: typeof import("./abonnement"), A: typeof import("./accounts"), D: typeof import("./db");

beforeAll(async () => {
  F = await fauxStripe();
  Object.assign(process.env, {
    TURSO_DATABASE_URL: `file:${join(mkdtempSync(join(tmpdir(), "conforva-")), "app.db")}`, AUTH_SECRET: "test-secret-test-secret-test-secret",
    STRIPE_API_URL: F.url, STRIPE_SECRET_KEY: "sk_test_x", STRIPE_WEBHOOK_SECRET: "whsec_x",
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  [S, B, A, D] = await Promise.all([import("./stripe"), import("./abonnement"), import("./accounts"), import("./db")]);
});
afterAll(() => F.fermer());

const compte = async (n: string) => (await A.createAccount(`${n}@exemple.fr`, null, "trois chats bleus"))!;
const vieillir = (id: string) => D.run("update subscriptions set checked_at = 0 where account_id = ?", [id]).then(() => B.oublier(id));

describe("offres", () => {
  it("chaque offre contient les précédentes, rien sans offre", () => {
    expect(PLANS.map((p) => PLANS.map((min) => couvre(p, min)))).toEqual([[true, false, false, false], [true, true, false, false], [true, true, true, false], [true, true, true, true]]);
    expect(couvre(null, "essentiel")).toBe(false);
  });
  it("crée les tarifs manquants dans Stripe une seule fois", async () => {
    await S.tarifs();
    expect([...F.etat.tarifs.values()].map((p) => [p.product.name, p.unit_amount])).toEqual([["Conforva Essentiel", 7900], ["Conforva Avancé", 14900], ["Conforva Pro", 29900], ["Conforva Ultime", 79900]]);
    vi.resetModules(); // autre instance du serveur
    const t = await (await import("./stripe")).tarifs();
    expect(t.prix.pro.id).toBe("price_pro");
    expect(F.etat.appels.filter((x) => x === "POST prices")).toHaveLength(4);
  });
  it("met les paramètres au format de Stripe", () => {
    expect(decodeURIComponent(S.encode({ a: { b: [{ c: 1 }, "x"] }, d: undefined, e: false }).toString())).toBe("a[b][0][c]=1&a[b][1]=x&e=false");
  });
});

describe("abonnement", () => {
  it("s'ouvre au paiement, change d'offre, puis se ferme à la résiliation", async () => {
    const a = await compte("a");
    expect(await B.planDe(a.id)).toBeNull();
    const url = await B.payer(a, "essentiel", SITE);
    expect(await B.planDe(a.id)).toBeNull();
    expect(F.page(url)).toBe(`${SITE}/abonnement?retour=paiement`);
    await B.synchroniser(a.id);
    expect(await B.planDe(a.id)).toBe("essentiel");

    expect(await B.payer(a, "essentiel", SITE)).toBe(`${SITE}/abonnement`); // déjà abonné : pas de second paiement
    F.page(await B.payer(a, "pro", SITE));
    await B.synchroniser(a.id);
    expect(await B.planDe(a.id)).toBe("pro");
    expect([...F.etat.abos.values()]).toHaveLength(1);

    [...F.etat.abos.values()][0]!.status = "canceled";
    await vieillir(a.id);
    expect(await B.planDe(a.id)).toBeNull();
    // un seul essai gratuit par compte
    await B.payer(a, "pro", SITE);
    expect([...F.etat.pages.values()].filter((p) => p.type === "paiement").map((p) => p.essai)).toEqual(["7", null]);
  });

  it("ferme la page de paiement précédente quand on en ouvre une autre", async () => {
    const a = await compte("b");
    const [u1, u2] = [await B.payer(a, "essentiel", SITE), await B.payer(a, "pro", SITE)];
    expect(F.page(u1)).toBeNull();
    expect(F.page(u2)).toContain("retour=paiement");
  });

  it("garde le dernier état connu si Stripe ne répond pas", async () => {
    const a = await compte("c");
    F.page(await B.payer(a, "pro", SITE));
    await B.synchroniser(a.id);
    await vieillir(a.id);
    F.etat.panne = true;
    expect(await B.planDe(a.id)).toBe("pro");
    await expect(B.resilierTout(a.id)).rejects.toThrow();
    F.etat.panne = false;
  });

  it("garde l'accès des abonnés quand le prix de vente change", async () => {
    const a = await compte("g");
    F.page(await B.payer(a, "avance", SITE));
    [...F.etat.abos.values()].at(-1)!.items.data[0]!.price = { id: "price_ancien", metadata: { offre: "avance" } };
    await B.synchroniser(a.id);
    expect(await B.planDe(a.id)).toBe("avance");
  });

  it("arrête les prélèvements quand le compte est supprimé, et sépare les comptes", async () => {
    const [a, b] = [await compte("d"), await compte("e")];
    F.page(await B.payer(a, "pro", SITE));
    F.page(await B.payer(b, "essentiel", SITE));
    await Promise.all([B.synchroniser(a.id), B.synchroniser(b.id)]);
    await B.resilierTout(a.id);
    await A.deleteAccount(a.id);
    B.oublier(a.id);
    expect(await B.planDe(a.id)).toBeNull();
    expect(await B.planDe(b.id)).toBe("essentiel");
    expect([...F.etat.abos.values()].slice(-2).map((s) => s.status)).toEqual(["canceled", "trialing"]);
  });

  it("recrée le client s'il a été supprimé chez Stripe", async () => {
    const a = await compte("f");
    await B.payer(a, "pro", SITE);
    F.etat.clients.clear();
    F.page(await B.payer(a, "pro", SITE));
    await B.synchroniser(a.id);
    expect(await B.planDe(a.id)).toBe("pro");
  });
});

describe("messages de Stripe", () => {
  it("n'accepte qu'une signature juste et récente", () => {
    const t = 1_900_000_000, body = '{"a":1}';
    const v1 = createHmac("sha256", "whsec_x").update(`${t}.${body}`).digest("hex");
    expect(S.signatureOk(body, `t=${t},v1=${v1}`, "whsec_x", t + 10)).toBe(true);
    expect(S.signatureOk(body + " ", `t=${t},v1=${v1}`, "whsec_x", t + 10)).toBe(false);
    expect(S.signatureOk(body, `t=${t},v1=${v1}`, "whsec_x", t + 1000)).toBe(false);
    expect(S.signatureOk(body, null, "whsec_x", t)).toBe(false);
    expect(S.signatureOk(body, `t=${t},v1=${v1}`, "", t)).toBe(false);
  });
});
