import { describe, expect, it } from "vitest";
import { droitRank, isSiren, OWNER_CODES, roleOf } from "./droits";

describe("nature du droit (propriétaire ou non)", () => {
  it("ne confond pas propriétaire, exploitant et gestionnaire", () => {
    expect(roleOf("P")).toBe("proprietaire");
    expect(roleOf("N")).toBe("proprietaire");
    expect(roleOf("E")).toBe("exploitant");
    expect(roleOf("R")).toBe("exploitant");
    expect(roleOf("G")).toBe("gestionnaire");
    expect(roleOf("S")).toBe("gestionnaire");
    expect(OWNER_CODES).not.toContain("G");
    expect(OWNER_CODES).not.toContain("E");
  });
  it("un code inconnu n'est jamais présenté comme propriétaire", () => expect(roleOf("?")).not.toBe("proprietaire"));
  it("la propriété l'emporte sur les autres droits", () => {
    expect(droitRank("P")).toBeLessThan(droitRank("B"));
    expect(droitRank("N")).toBeLessThan(droitRank("U"));
    expect(droitRank("E")).toBeLessThan(droitRank("G"));
  });
  it("reconnaît un vrai SIREN", () => {
    expect(isSiren("210100046")).toBe(true);
    expect(isSiren("U20848978")).toBe(false);
  });
});
