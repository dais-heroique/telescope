import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { latToTileY, lonToTileX } from "@/lib/geo/tile-index";

let R: typeof import("./search"), D: typeof import("./db");
const avant = process.env.VIGIE_SHARDS;
const carre = (x0: number, y0: number, x1: number, y1: number) => ({ type: "Polygon" as const, coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]] as [number, number][]] });

beforeAll(async () => {
  Object.assign(process.env, { VIGIE_SHARDS: "0", TURSO_DATABASE_URL: `file:${join(mkdtempSync(join(tmpdir(), "conforva-")), "data.db")}` });
  [R, D] = await Promise.all([import("./search"), import("./db")]);
  const { DATA_TABLES } = await import("./data-schema");
  await D.db().executeMultiple(DATA_TABLES);
  const ajouter = async (idu: string, lon: number, lat: number, score: number | null) => {
    await D.db().execute({
      sql: "insert into parcelles (idu, dep, insee, section, numero, contenance, lon, lat, t16x, t16y, geom, score) values (?, '74', ?, 'AB', '1', 500, ?, ?, ?, ?, x'00', ?)",
      args: [idu, idu.slice(0, 5), lon, lat, lonToTileX(lon, 16), latToTileY(lat, 16), score],
    });
  };
  await ajouter("74010000AB0001", 6.1201, 45.9001, 20);
  await ajouter("74010000AB0002", 6.1205, 45.9005, 80);
  await ajouter("74281000AB0003", 6.1209, 45.9009, null);
  await ajouter("74010000AB0004", 6.14, 45.92, 99);
  return () => { process.env.VIGIE_SHARDS = avant; };
});
const chercher = (p: object, o?: object) => R.searchParcels(R.searchSchema.parse(p), o);

describe("recherche de biens", () => {
  it("ne garde que les biens de la zone dessinée, les mieux notés d'abord", async () => {
    const r = await chercher({ polygon: carre(6.12, 45.9, 6.121, 45.901) });
    expect(r.rows.map((x) => x.idu)).toEqual(["74010000AB0002", "74010000AB0001", "74281000AB0003"]);
    expect(r.total).toBe(3);
  });
  it("découpe au plus juste : un bien dans l'emprise mais hors du tracé est écarté", async () => {
    const triangle = { type: "Polygon", coordinates: [[[6.12, 45.9], [6.121, 45.9], [6.12, 45.901], [6.12, 45.9]]] };
    expect((await chercher({ polygon: triangle })).rows.map((x) => x.idu)).toEqual(["74010000AB0001"]);
  });
  it("rend des coordonnées et aucune colonne de travail", async () => {
    const [x] = (await chercher({ bbox: [6.12, 45.9, 6.121, 45.901] })).rows;
    expect(x).toMatchObject({ lon: 6.1205, lat: 45.9005 });
    expect(Object.keys(x!).filter((k) => k.startsWith("_"))).toEqual([]);
  });
  it("se limite à une commune, signale une liste coupée et une zone trop large", async () => {
    const bbox = [6.12, 45.9, 6.121, 45.901];
    expect((await chercher({ bbox }, { insee: "74281" })).total).toBe(1);
    expect((await chercher({ bbox }, { rawLimit: 2 })).truncated).toBe(true);
    expect((await chercher({ bbox: [2, 44, 6, 48] })).tooWide).toBe(true);
    expect((await chercher({})).total).toBe(0);
  });
});
