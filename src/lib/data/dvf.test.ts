import { expect, it } from "vitest";
import { debutVentes } from "./dvf";

it("début des ventes publiées : cinq ans, qui avancent en avril et en octobre", () => {
  const le = (s: string) => debutVentes(new Date(`${s}T12:00:00`));
  expect(le("2026-10-25")).toBe("juillet 2021");
  expect(le("2027-01-01")).toBe("juillet 2021");
  expect(le("2027-03-31")).toBe("juillet 2021");
  expect(le("2027-04-01")).toBe("janvier 2022");
  expect(le("2027-10-01")).toBe("juillet 2022");
});
