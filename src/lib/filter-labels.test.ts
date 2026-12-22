import { describe, expect, it } from "vitest";
import { describeFilters } from "./filter-labels";
import { buildWhere, filtersSchema, parseNumber } from "./filters";
import { MODULE_LIST } from "@/config/modules";
import { landCanMatch } from "./server/overview";

describe("saisie des nombres", () => {
  it.each([["10 000", 10000], ["10\u202f000", 10000], ["10.000", 10000], ["1.234.567", 1234567], ["1500 m²", 1500], ["2,5", 2.5], ["250000 €", 250000], ["", null], ["abc", null]])("%s", (raw, v) => {
    expect(parseNumber(raw as string)).toBe(v);
  });
});

describe("filtres en clair", () => {
  it("résume chaque critère", () => {
    expect(describeFilters({ surfParcelle: [10000, null], dpe: ["F", "G"], plu: ["U", "AU"] }).map((x) => x.label)).toEqual(["Terrain : 10 000 m² ou plus", "DPE F, G", "Constructible ou Futur constructible"]);
  });
  it("toutes les recherches prêtes sont valides et décrites", () => {
    for (const r of MODULE_LIST.flatMap((m) => m.ready)) {
      expect(filtersSchema.safeParse(r.filters).success).toBe(true);
      expect(describeFilters(r.filters).length).toBe(Object.keys(r.filters).length);
      expect(buildWhere(r.filters).text).not.toBe("");
    }
  });
});

describe("terrains nus", () => {
  it("ne sont lus que si les filtres peuvent les concerner", () => {
    expect(landCanMatch({ surfParcelle: [10000, null] })).toBe(true);
    expect(landCanMatch({ terrainNu: true, plu: ["U"] })).toBe(true);
    expect(landCanMatch({ surfParcelle: [10000, null], dpe: ["F"] })).toBe(false);
    expect(landCanMatch({ pm: "societes" })).toBe(false);
    expect(landCanMatch({})).toBe(false);
  });
});
