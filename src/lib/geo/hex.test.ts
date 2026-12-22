import { describe, expect, it } from "vitest";
import { hexAt, hexCenter, hexRing } from "./hex";

describe("grille d'hexagones", () => {
  it("le centre d'une case appartient à cette case", () => {
    for (const [q, r] of [[0, 0], [5, -3], [12345, 6789], [-7, 11]] as const) {
      const [x, y] = hexCenter(q, r, 17);
      expect(hexAt(x, y, 17).map((v) => v + 0)).toEqual([q, r]);
    }
  });
  it("un point est toujours à moins d'un rayon du centre de sa case", () => {
    for (let i = 0; i < 500; i++) {
      const x = (i * 7919) % 1000, y = (i * 104729) % 1000;
      const [cx, cy] = hexCenter(...hexAt(x, y, 20), 20);
      expect(Math.hypot(cx - x, cy - y)).toBeLessThanOrEqual(20.0001);
    }
  });
  it("anneau fermé", () => {
    const ring = hexRing(0, 0, 10);
    expect(ring).toHaveLength(7);
    expect(ring[0]).toEqual(ring[6]);
  });
});
