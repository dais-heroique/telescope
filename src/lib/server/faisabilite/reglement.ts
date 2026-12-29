import type { Donnees } from "@/lib/faisabilite/types";

/** Règlement du plan d'urbanisme : téléchargement du PDF officiel, texte page par page, choix des pages utiles, contrôle des citations. */
export interface Reglement { nom: string; url: string | null; pages: string[]; source: "officiel" | "fourni" }

const TAILLE_MAX = 45e6;
/** Texte envoyé à Claude, en caractères : assez pour tout le règlement d'une petite commune ou la zone concernée d'une grande ville. */
export const BUDGET = 330_000;
/** En dessous, le PDF est une simple page de renvoi vers le site de la collectivité, ou un scan sans texte. */
const TEXTE_MIN = 4000;

export interface RefReglement { partition: string | null; docId: string | null; nomfic: string | null; urlfic: string | null }

const sansAncre = (s: string) => s.split("#")[0]!.trim();
const publique = (u: string) => {
  try {
    const x = new URL(u);
    return x.protocol === "https:" && x.hostname.includes(".") && !/^[\d.:[\]]+$/.test(x.hostname) && !/\.(local|internal)$/.test(x.hostname) && (!x.port || x.port === "443");
  } catch {
    return false;
  }
};

/** Adresses possibles du PDF, la copie officielle du Géoportail de l'urbanisme d'abord. */
export function adresses(r: RefReglement): string[] {
  const out: string[] = [];
  const fic = r.nomfic ? sansAncre(r.nomfic) : "";
  if (r.partition && r.docId && /^[\w.-]+\.pdf$/i.test(fic) && /^\w+$/.test(r.partition) && /^\w+$/.test(r.docId)) out.push(`https://data.geopf.fr/annexes/gpu/documents/${r.partition}/${r.docId}/${fic}`);
  const u = r.urlfic ? sansAncre(r.urlfic) : "";
  if (/\.pdf$/i.test(u) && publique(u)) out.push(u);
  return out;
}

async function telecharger(url: string): Promise<Uint8Array | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(25_000) });
  if (!res.ok || !res.body || Number(res.headers.get("content-length") ?? 0) > TAILLE_MAX) return null;
  const morceaux: Uint8Array[] = [];
  let n = 0;
  for await (const m of res.body as unknown as AsyncIterable<Uint8Array>) {
    n += m.length;
    if (n > TAILLE_MAX) return null;
    morceaux.push(m);
  }
  const b = Buffer.concat(morceaux);
  return b.subarray(0, 1024).includes("%PDF") ? new Uint8Array(b) : null;
}

export async function textePdf(pdf: Uint8Array): Promise<string[]> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const doc = await getDocumentProxy(pdf, { verbosity: 0 });
  const { text } = await extractText(doc, { mergePages: false });
  return text;
}

export async function lireReglement(refs: RefReglement[]): Promise<Reglement | null> {
  const refusees = new Set<string>();
  // Deux essais par adresse : le serveur officiel a parfois un trou de quelques secondes
  for (const url of [...new Set(refs.flatMap(adresses))].flatMap((u) => [u, u])) {
    if (refusees.has(url)) continue;
    try {
      const pdf = await telecharger(url);
      const pages = pdf ? await textePdf(pdf) : [];
      if (pages.reduce((s, p) => s + p.length, 0) >= TEXTE_MIN) return { nom: decodeURIComponent(url.split("/").pop()!), url, pages, source: "officiel" };
      refusees.add(url);
    } catch (e) {
      console.warn("[faisabilite] règlement illisible", new URL(url).host, e instanceof Error ? e.message : e);
    }
  }
  return null;
}

const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** « UCe1b » → UCe1b, UCe1, UCe, UC : le règlement regroupe souvent les secteurs d'une même zone. */
export function codesZone(libelle: string): string[] {
  const net = libelle.trim().split(/[(*]/)[0]!.trim();
  const c = net.split(/\s/)[0]!;
  // « UA 1 » s'écrit aussi « UA1 »
  const out = /^\S+ \d\w*$/.test(net) ? [net, net.replace(" ", ""), c] : [c];
  for (let s = c.slice(0, -1); s.length >= 2 || (s.length === 1 && c.length === 2 && /[AUN]/.test(s)); s = s.slice(0, -1)) out.push(s.replace(/[.\-/]$/, ""));
  return [...new Set(out)].filter((s) => /[A-Z]/.test(s));
}

/** Pages à lire : tout si le texte tient dans le budget, sinon les pages de la zone, leurs suites et les règles communes. */
export function choisirPages(pages: string[], zones: Donnees["zones"], debut: number | null = null, budget = BUDGET): number[] {
  const toutes = pages.map((_, i) => i);
  if (pages.reduce((s, p) => s + p.length, 0) <= budget) return toutes;
  const note = pages.map(() => 0);
  for (const z of zones) {
    codesZone(z.libelle).forEach((code, rang) => {
      const exact = new RegExp(`(?:zones?|secteurs?|sous-secteurs?)\\s+(?:urbaines?\\s+)?${echapper(code)}(?![A-Za-z0-9])`, "i");
      const mot = new RegExp(`(?<![A-Za-z0-9])${echapper(code)}(?![A-Za-z0-9])`);
      pages.forEach((p, i) => { if (exact.test(p)) note[i]! += 12 / (rang + 1); else if (code.length > 1 && mot.test(p)) note[i]! += 5 / (rang + 1); });
    });
  }
  const zone = [...note];
  // un chapitre continue sur les pages suivantes, sans toujours répéter le nom de la zone
  zone.forEach((n, i) => { if (n >= 4) for (let k = 1; k <= 4; k++) if (i + k < note.length) note[i + k]! += (n * 0.5) / k; });
  if (debut !== null) for (let k = 0; k < 30; k++) if (debut + k < note.length) note[debut + k]! += 8 - k * 0.2;
  pages.forEach((p, i) => {
    if (/dispositions (générales|communes)|applicables? (à|dans) toutes les zones|règles communes/i.test(p)) note[i]! += 3;
    note[i]! += ["emprise au sol", "hauteur", "stationnement", "limites séparatives", "espaces verts", "pleine terre", "alignement"].filter((m) => p.toLowerCase().includes(m)).length * 0.5;
    if ((p.match(/\.{6,}/g) ?? []).length > 6) note[i]! *= 0.3; // sommaire
  });
  const gardees: number[] = [];
  let n = 0;
  for (const i of toutes.toSorted((a, b) => note[b]! - note[a]! || a - b)) {
    if (n + pages[i]!.length > budget) continue;
    gardees.push(i);
    n += pages[i]!.length;
  }
  return gardees.sort((a, b) => a - b);
}

const nu = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Cherche la citation dans le règlement : renvoie la page (1 = première) où elle figure vraiment, ou `null`. */
export function retrouver(citation: string | null, page: number | null, pages: string[]): number | null {
  const c = nu(citation ?? "");
  if (c.length < 12) return null;
  // Une citation peut être coupée par « … » ou un saut de page : son début ou sa fin suffit
  const bouts = [c, c.slice(0, 60), c.slice(-60)].filter((b) => b.length >= 12);
  const ordre = page ? [page - 1, page, page - 2, ...pages.keys()] : [...pages.keys()];
  const vus = new Map<number, string>();
  for (const b of bouts) for (const i of ordre) {
    if (i < 0 || i >= pages.length) continue;
    if (!vus.has(i)) vus.set(i, nu(pages[i]!));
    if (vus.get(i)!.includes(b)) return i + 1;
  }
  return null;
}
