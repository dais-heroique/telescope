import { describe, expect, it } from "vitest";
import { dpeValables, marquerRemplaces } from "./dpe";
import type { DpeEntry } from "./types";

const d = (numero: string, date: string, etiquette: string, surface: number, plus: Partial<DpeEntry> = {}): DpeEntry =>
  ({ numero, kind: "existant", date, etiquette, ges: null, type: "maison", surface, conso: null, adresse: null, lieu: "87024_1", banDate: null, validiteFin: `${Number(date.slice(0, 4)) + 10}${date.slice(4)}`, ...plus });
const valables = (l: DpeEntry[]) => dpeValables(marquerRemplaces(l), "2027-01-01").map((e) => e.numero);

describe("DPE qui comptent", () => {
  it("maison rénovée : l'ancien DPE ne compte plus", () => {
    expect(valables([d("b", "2025-04-02", "D", 99.3), d("a", "2023-04-03", "F", 94.9)])).toEqual(["b"]);
  });
  it("deux maisons sur la même parcelle : les deux comptent", () => {
    expect(valables([d("b", "2026-10-29", "E", 138), d("a", "2025-03-02", "G", 99)])).toEqual(["b", "a"]);
    expect(valables([d("b", "2026-10-29", "E", 99, { lieu: "87024_2" }), d("a", "2025-03-02", "G", 99)])).toEqual(["b", "a"]);
  });
  it("appartements identiques : tous comptent ; DPE de plus de dix ans et locaux tertiaires : aucun", () => {
    expect(valables([d("b", "2026-10-29", "C", 40, { type: "appartement" }), d("a", "2025-03-02", "G", 40, { type: "appartement" })])).toEqual(["b", "a"]);
    expect(valables([d("a", "2016-05-02", "G", 80), d("t", "2025-03-02", "G", 400, { kind: "tertiaire", type: null })])).toEqual([]);
  });
});
