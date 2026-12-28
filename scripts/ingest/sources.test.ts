import { describe, expect, it } from "vitest";
import { pertes } from "../export/make-shards";
import { parseGpuDate } from "./plu";
import { moisPrecedent } from "./sitadel";

describe("dates du Géoportail de l'urbanisme", () => {
  it("lit les deux écritures et écarte les dates impossibles", () => {
    expect(parseGpuDate("20190527")).toBe("2019-05-27");
    expect(parseGpuDate("2019-05-27Z")).toBe("2019-05-27");
    for (const v of ["20162201", "20000000", "19685127", "20230230", "00010101", "", null]) expect(parseGpuDate(v)).toBeNull();
  });
});

describe("contrôle avant publication", () => {
  it("signale une table qui a fondu, pas une petite variation ni une première publication", () => {
    expect(pertes({ dpe: 1000, permis: 500 }, { dpe: 790, permis: 495 })).toEqual(["dpe : 1000 → 790"]);
    expect(pertes({ dpe: 1000 }, {})).toEqual(["dpe : 1000 → 0"]);
    expect(pertes(undefined, { dpe: 3 })).toEqual([]);
    expect(pertes({ rnic_copros: 5 }, { rnic_copros: 2 })).toEqual([]);
  });
});

it("permis de construire : version précédente quand celle du mois n'est pas encore diffusée", () => {
  expect(moisPrecedent("2026-12")).toBe("2026-11");
  expect(moisPrecedent("2026-01")).toBe("2025-12");
});
