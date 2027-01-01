import { describe, expect, it } from "vitest";
import { addressKey, addressKeySansCp, aRemplir, DEFAULT_TEMPLATE, renderTemplate, toParagraphs } from "./render";

describe("modèles de courriers", () => {
  it("remplace les variables et laisse visibles les inconnues", () => {
    expect(renderTemplate("Bonjour {{ destinataire }}, {{adresse_bien}} {{inconnue}}", { destinataire: "Mme X", adresse_bien: "1 rue A" })).toBe("Bonjour Mme X, 1 rue A {{inconnue}}");
  });
  it("signale ce qui laisserait un trou dans la lettre", () => {
    expect(aRemplir(DEFAULT_TEMPLATE.body, { agent: "", agence: " ", signature: "" })).toEqual(["votre nom", "le nom de l'agence", "la signature"]);
    expect(aRemplir("Je suis {{ agent }}.", { agent: "", agence: "" })).toEqual(["votre nom"]);
    expect(aRemplir(DEFAULT_TEMPLATE.body, { agent: "A", agence: "B", signature: "A" })).toEqual([]);
  });
  it("découpe en paragraphes", () => {
    expect(toParagraphs("A\nB\n\n\nC\n")).toEqual(["A\nB", "C"]);
  });
  it("une variable nommée comme une fonction interne reste visible", () => {
    expect(renderTemplate("{{constructor}}", {})).toBe("{{constructor}}");
  });
  it("même adresse avec ou sans code postal", () => {
    expect(addressKeySansCp("12 Rue Royale, 74000 Annecy")).toBe(addressKeySansCp("12 rue royale Annecy"));
    expect(addressKeySansCp("12 Rue Royale, 74000 Annecy")).not.toBe(addressKeySansCp("14 rue royale Annecy"));
  });
  it("normalise les adresses (accents, casse, ponctuation)", () => {
    expect(addressKey("12, Rue de l'Église — 74000 Annecy")).toBe("12 rue de l eglise 74000 annecy");
    expect(addressKey("12 RUE DE L'EGLISE 74000 ANNECY")).toBe(addressKey("12, Rue de l'Église 74000 Annecy"));
  });
});
