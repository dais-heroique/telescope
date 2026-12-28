import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { FAISABILITES_PAR_MOIS } from "@/config/offres";
import type { Donnees, Pt } from "@/lib/faisabilite/types";
import { fauxClaude } from "../../../../e2e/faux-claude.mjs";
import { adresses, choisirPages, codesZone, retrouver } from "./reglement";

type Faux = { url: string; etat: { demandes: { model: string; betas?: string[]; output_config: { format: { type: string } }; messages: { content: { text: string }[] }[] }[]; fin: string; statut: number }; fermer: () => void };
let F: Faux, I: typeof import("./ia"), E: typeof import("./index"), D: typeof import("../db");
beforeAll(async () => {
  F = await fauxClaude();
  Object.assign(process.env, { TURSO_DATABASE_URL: `file:${join(mkdtempSync(join(tmpdir(), "conforva-")), "app.db")}`, ANTHROPIC_BASE_URL: F.url, ANTHROPIC_API_KEY: "sk-test" });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  [I, E, D] = await Promise.all([import("./ia"), import("./index"), import("../db")]);
});
afterAll(() => F.fermer());

describe("règlement", () => {
  it("trouve la copie officielle et refuse les adresses internes", () => {
    const r = { partition: "DU_64102", docId: "e5bd", nomfic: "64102_reglement.pdf#U", urlfic: "https://www.ville.fr/plu/reg.pdf#page=3" };
    expect(adresses(r)).toEqual(["https://data.geopf.fr/annexes/gpu/documents/DU_64102/e5bd/64102_reglement.pdf", "https://www.ville.fr/plu/reg.pdf"]);
    for (const urlfic of ["http://ville.fr/a.pdf", "https://127.0.0.1/a.pdf", "https://localhost/a.pdf", "https://x.internal/a.pdf", "https://ville.fr:8080/a.pdf", "https://ville.fr/a.zip"]) expect(adresses({ ...r, partition: "../x", urlfic }), urlfic).toEqual([]);
  });
  it("remonte du secteur à la zone", () => {
    expect(codesZone("UCe1b")).toEqual(["UCe1b", "UCe1", "UCe", "UC"]);
    expect(codesZone("UA 1")).toEqual(["UA 1", "UA1", "UA", "U"]);
    expect(codesZone("1AU")).toEqual(["1AU", "1A"]);
  });
  it("garde les pages de la zone quand le règlement est trop long", () => {
    const pages = Array.from({ length: 100 }, (_, i) => `Page ${i} ${i >= 40 && i < 45 ? "Zone UB : hauteur et emprise au sol" : `Zone N`} ${"texte ".repeat(200)}`);
    const p = choisirPages(pages, [{ libelle: "UBa", nom: null, type: "U", part: 100 }], null, 12_000);
    expect(p).toEqual(expect.arrayContaining([40, 41, 42, 43, 44]));
    expect(p.length).toBeLessThan(12);
    expect(choisirPages(pages, [], null, 1e9)).toHaveLength(100);
  });
  it("retrouve une citation malgré les accents, les sauts de ligne et une mauvaise page", () => {
    const pages = ["Sommaire", "La hauteur maximale des\nconstructions est fixée à 12 mètres à l’égout."];
    expect(retrouver("la hauteur maximale des constructions est fixée à 12 mètres", 1, pages)).toBe(2);
    expect(retrouver("la hauteur maximale des constructions est fixée à 15 mètres", 2, pages)).toBeNull();
    expect(retrouver("12 m", 2, pages)).toBeNull();
  });
});

const carre = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
const donnees: Donnees = {
  adresse: "1 rue de l'Essai", commune: "Essai", insee: "64102", centre: [0, 0], zones: [{ libelle: "UB", nom: null, type: "U", part: 100 }], rnu: false, prescriptions: [], servitudes: [], risques: [], pente: null, bati: [], prix: [], permis: [], reglement: null,
  terrain: { origine: [0, 0], parcelles: [{ idu: "64102000AB0001", contenance: 1200, polygones: [[carre(0, 0, 30, 40)]] }], voisines: [], bati: [], limites: [{ a: [0, 0], b: [30, 0], voie: true }], surface: 1200 },
};

describe("analyse", () => {
  const reg = { nom: "reglement.pdf", url: null, source: "fourni" as const, pages: ["Sommaire", `Zone UB. La hauteur maximale des constructions ne peut pas dépasser douze mètres au faîtage, mesurés depuis le sol naturel. ${"Texte du règlement. ".repeat(20)}`] };
  it("contrôle chaque citation et ne transmet rien sur la personne", async () => {
    const { rep, lues } = await I.analyser(donnees, reg, "logements", "des petits logements", true, null);
    expect(lues).toBe(2);
    expect(rep.regles.find((r) => r.mesure === "hauteur_max_m")).toMatchObject({ verifiee: true, page: 2, valeur: 12 });
    expect(rep.regles.find((r) => r.mesure === "recul_limites_m")?.verifiee).toBe(false);
    expect(rep.regles.find((r) => r.theme === "Destinations")?.mesure).toBeNull();
    const d = F.etat.demandes.at(-1)!;
    expect(d.output_config.format.type).toBe("json_schema");
    expect(d.messages[0]!.content.map((c) => c.text).join("")).not.toMatch(/@|proprietaire/i);
  });
  it("dit clairement quand Claude s'arrête ou ne répond pas", async () => {
    F.etat.fin = "refusal";
    await expect(I.analyser(donnees, reg, "logements", "", true, null)).rejects.toThrow("Relancez l'étude");
    F.etat.fin = "end_turn";
    F.etat.statut = 401;
    await expect(I.analyser(donnees, reg, "logements", "", true, null)).rejects.toThrow("momentanément fermé");
    F.etat.statut = 200;
  });
});

describe("nombre d'études", () => {
  const d = { idus: ["64102000AB0001"], programme: "logements" as const, souhaits: "", demolir: true };
  it("compte les études réussies et en cours, pas les échecs, même après suppression", async () => {
    const ids: string[] = [];
    for (let i = 0; i < FAISABILITES_PAR_MOIS; i++) ids.push((await E.ouvrir("o1", d))!);
    expect(await E.ouvrir("o1", d)).toBeNull();
    expect(await E.ouvrir("o2", d)).not.toBeNull();
    expect(await E.ouvrir("o2", d, 1)).toBeNull();
    await D.run("update faisabilites set statut = 'erreur' where id = ?", [ids[0]!]);
    expect(await E.ouvrir("o1", d)).not.toBeNull();
    await D.run("update faisabilites set statut = 'termine' where id = ?", [ids[1]!]);
    await E.supprimer("o2", ids[1]!); // pas la sienne
    expect(await E.lireEtude("o1", ids[1]!)).not.toBeNull();
    await E.supprimer("o1", ids[1]!);
    expect(await E.lireEtude("o1", ids[1]!)).toBeNull();
    expect(await E.utilisees("o1")).toBe(FAISABILITES_PAR_MOIS);
    // Serveur arrêté en route : l'étude passe en échec et n'est plus comptée
    await D.run("update faisabilites set updated_at = 0 where id = ?", [ids[2]!]);
    expect((await E.lireEtude("o1", ids[2]!))?.statut).toBe("erreur");
    expect(await E.utilisees("o1")).toBe(FAISABILITES_PAR_MOIS - 1);
  });
});
