import { describe, expect, it } from "vitest";
import { pertes } from "../export/make-shards";
import { anneesPubliees } from "./dvf";
import { colonnesVacance } from "./loyers";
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

describe("fichiers publiés sur data.gouv.fr", () => {
  const f = (title: string) => ({ title, format: "csv.gz", url: title });
  it("ventes : toutes les années publiées, sans le fichier unique, et refus si une année manque", () => {
    const oct = ["DVF 2021 (2nd semestre)", "DVF 2022", "DVF 2023", "DVF 2024", "DVF 2025", "DVF 2026 (1er semestre)", "DVF juillet 2021 - juin 2026 - fichier unique"].map(f);
    expect(anneesPubliees([...oct].reverse()).map((x) => x.annee)).toEqual([2021, 2022, 2023, 2024, 2025, 2026]);
    expect(() => anneesPubliees(oct.filter((r) => r.title !== "DVF 2023"))).toThrow(/incomplètes/);
    expect(() => anneesPubliees(oct.slice(3))).toThrow(/incomplètes/);
  });
  it("logements vacants : dernière année complète du fichier", () => {
    const cols = ["CODGEO_26", "pp_vacant_26", "ff_pp_total_25", "pp_vacant_25", "ff_pp_total_24", "pp_vacant_24", "DEP"];
    expect(colonnesVacance(cols)).toEqual({ commune: "CODGEO_26", total: "ff_pp_total_25", vacants: "pp_vacant_25", annee: 2024 });
    expect(colonnesVacance(["CODGEO_27", "pp_vacant_27", "ff_pp_total_26", "pp_vacant_26", ...cols.slice(1)]).annee).toBe(2025);
    expect(() => colonnesVacance(["DEP"])).toThrow(/inattendues/);
  });
});

it("permis de construire : version précédente quand celle du mois n'est pas encore diffusée", () => {
  expect(moisPrecedent("2026-12")).toBe("2026-11");
  expect(moisPrecedent("2026-01")).toBe("2025-12");
});
