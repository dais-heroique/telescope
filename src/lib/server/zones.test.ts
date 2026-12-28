import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

let Z: typeof import("./zones"), D: typeof import("./db"), S: typeof import("./shards");
beforeAll(async () => {
  Object.assign(process.env, { VIGIE_SHARDS: "1", TURSO_DATABASE_URL: `file:${join(mkdtempSync(join(tmpdir(), "conforva-")), "app.db")}`, AUTH_SECRET: "test-secret-test-secret-test-secret" });
  [Z, D, S] = await Promise.all([import("./zones"), import("./db"), import("./shards")]);
});
const relire = async (id: string, plan: Parameters<typeof Z.choixDe>[1]) => (await Z.choixDe(id, plan))?.choisis.map((c) => c.dep).sort() ?? null;

describe("départements d'une offre", () => {
  it("1 pour Essentiel, 5 pour Avancé, toute la France ensuite", async () => {
    expect(await Z.departementsDe("a", "essentiel")).toEqual([]);
    expect(await Z.choisir("a", "essentiel", ["69", "38"])).toBeTruthy();
    expect(await Z.choisir("a", "essentiel", ["99"])).toBeTruthy();
    expect(await Z.choisir("a", "essentiel", ["69"])).toBeNull();
    expect(await relire("a", "essentiel")).toEqual(["69"]);
    expect(await Z.choisir("a", "avance", ["69", "38", "01", "2A", "974", "75"])).toBeTruthy();
    expect(await Z.choisir("a", "avance", ["69", "38", "01", "2A", "974"])).toBeNull();
    expect(await Z.departementsDe("a", "pro")).toBeNull();
    expect(await Z.departementsDe("a", "ultime")).toBeNull();
  });
  it("un département ne se remplace qu'après 30 jours", async () => {
    await Z.choisir("b", "essentiel", ["69"]);
    expect(await Z.choisir("b", "essentiel", ["38"])).toMatch(/Rhône/);
    await D.run("update account_departements set chosen_at = chosen_at - 31 * 86400 where account_id = ?", ["b"]);
    expect(await Z.choisir("b", "essentiel", ["38"])).toBeNull();
    expect(await relire("b", "essentiel")).toEqual(["38"]);
  });
  it("ferme les données des autres départements, et donne à chaque choix sa propre adresse de carte", async () => {
    await expect(S.dansZone(["69"], () => S.withData({ idus: ["75101000AB0001"] }, async () => 1))).rejects.toBeInstanceOf(S.HorsZone);
    expect(Z.cleTuiles(["69"])).not.toBe(Z.cleTuiles(["38"]));
    expect(Z.cleTuiles(["01", "69"])).toBe(Z.cleTuiles(["69", "01"]));
  });
});
