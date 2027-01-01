import { expect, it } from "vitest";
import { net } from "./pdf-texte";

it("texte des PDF : uniquement des caractères que la police possède", () => {
  expect(net(`${(1234567).toLocaleString("fr-FR")} €/m²`)).toBe("1\u00a0234\u00a0567 €/m²");
  expect(net("Śliwa, 12 rue de l’Œuvre… 👍 ≤ 3 m")).toBe("Sliwa, 12 rue de l’Œuvre…  au plus  3 m");
});
