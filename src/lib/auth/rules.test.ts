import { describe, expect, it } from "vitest";
import { emailSchema, passwordProblem, safeNext } from "./rules";

describe("règles des comptes", () => {
  it("refuse les mots de passe courts, évidents ou identiques à l'e-mail", () => {
    expect(passwordProblem("court")).not.toBeNull();
    expect(passwordProblem("motdepasse")).not.toBeNull();
    expect(passwordProblem("aaaaaaaaaaaa")).not.toBeNull();
    expect(passwordProblem("jean@exemple.fr", "Jean@Exemple.fr")).not.toBeNull();
    expect(passwordProblem("trois chats bleus")).toBeNull();
  });
  it("normalise l'e-mail", () => {
    expect(emailSchema.parse("  Jean@Exemple.FR ")).toBe("jean@exemple.fr");
    expect(emailSchema.safeParse("pas un mail").success).toBe(false);
  });
  it("ne redirige jamais hors du site", () => {
    expect(safeNext("/crm?x=1")).toBe("/crm?x=1");
    for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "/\t/evil.example", "/.//evil.example", "/x/..//evil.example", null, ""]) expect(safeNext(bad)).toBe("/carte");
  });
});
