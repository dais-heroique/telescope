/**
 * Données par « morceaux » (shards) : chaque département est publié dans une release GitHub (`data-<dep>`) sous forme de
 * fichiers SQLite compressés en brotli (un par groupe de communes voisines). L'application ne télécharge que les morceaux
 * de la zone regardée, les décompresse dans /tmp et les interroge en lecture seule. Aucune base en ligne, aucun quota.
 *
 *  - DATA_REPO         dépôt GitHub public hébergeant les releases (défaut : dais-heroique/telescope)
 *  - DATA_SHARDS_DIR   dossier local contenant manifest-<dep>.json et les .db.br (développement / tests)
 *  - VIGIE_SHARDS      « 1 » pour activer hors production, « 0 » pour désactiver
 */
import { createClient, type Client } from "@libsql/client";
import { AsyncLocalStorage } from "node:async_hooks";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, utimesSync } from "node:fs";
import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createBrotliDecompress } from "node:zlib";
import { depOf, nomDep } from "@/lib/geo/departements";
import departements from "@/lib/geo/departements.json";

type BBox = [number, number, number, number];
export interface ShardInfo { id: number; file: string; raw: number; size: number; bbox: BBox; communes: { insee: string; bbox: BBox; n: number }[]; }
export interface FileInfo { file: string; raw: number; size: number }
/** `overview` / `overviewLand` : fichiers de vue large (absents des données construites avant leur ajout). */
export interface Manifest { v: number; dep: string; builtAt: string; shards: ShardInfo[]; overview?: FileInfo; overviewLand?: FileInfo }

/** Zone trop large : trop de morceaux à lire d'un coup. */
export class ScopeTooWide extends Error {
  constructor() { super("zone trop large"); }
}

/** Données demandées hors des départements de l'offre. */
export class HorsZone extends Error {
  constructor(dep?: string) { super(dep ? `${nomDep(dep)} n'est pas dans votre offre.` : "Cette zone n'est pas dans vos départements."); }
}

const zone = new AsyncLocalStorage<string[] | null>();
/** Limite les données lues par `fn` à ces départements (`null` : toute la France). */
export const dansZone = <T>(deps: string[] | null, fn: () => Promise<T>) => zone.run(deps, fn);
const permis = (dep: string) => zone.getStore()?.includes(dep) ?? true;

export const MAX_SHARDS = 8; // SQLite attache au plus 10 bases à une même connexion
const CACHE_DIR = path.join(os.tmpdir(), "conforva-shards");
const MANIFEST_TTL = 10 * 60_000;
const DEP_MARGIN = 0.25; // les emprises départementales sont dérivées des centres de communes

export const shardsEnabled = () => {
  if (process.env.VIGIE_SHARDS === "0") return false;
  if (process.env.VIGIE_SHARDS === "1" || process.env.DATA_SHARDS_DIR) return true;
  return process.env.NODE_ENV === "production";
};

const repo = () => process.env.DATA_REPO || "dais-heroique/telescope";
export { depOf };
const inter = (a: BBox, b: BBox, m = 0) => a[0] <= b[2] + m && a[2] >= b[0] - m && a[1] <= b[3] + m && a[3] >= b[1] - m;

/* ───────── manifests ───────── */
const manifests = new Map<string, { at: number; m: Manifest | null; p?: Promise<Manifest | null> }>();

async function loadManifest(dep: string): Promise<Manifest | null> {
  try {
    const dir = process.env.DATA_SHARDS_DIR;
    if (dir) {
      const f = path.join(dir, `manifest-${dep}.json`);
      return existsSync(f) ? (JSON.parse(await readFile(f, "utf8")) as Manifest) : null;
    }
    const lire = () => fetch(`https://github.com/${repo()}/releases/download/data-${dep}/manifest-${dep}.json`, { signal: AbortSignal.timeout(10_000), redirect: "follow" });
    let res = await lire();
    if (!res.ok) { // le manifeste disparaît une seconde ou deux quand une mise à jour le remplace
      await new Promise((r) => setTimeout(r, 2500));
      res = await lire();
    }
    if (!res.ok) return null;
    return (await res.json()) as Manifest;
  } catch (e) {
    console.warn(`[shards] manifest ${dep} indisponible :`, e instanceof Error ? e.message : e);
    return null;
  }
}

export async function manifestFor(dep: string): Promise<Manifest | null> {
  const c = manifests.get(dep);
  if (c && Date.now() - c.at < (c.m ? MANIFEST_TTL : 2 * 60_000)) return c.p ? c.p : c.m;
  const p = loadManifest(dep).then((lu) => {
    // panne passagère ou publication en cours : on garde la version connue plutôt que d'annoncer un département vide
    const m = lu ?? c?.m ?? null;
    manifests.set(dep, { at: Date.now(), m });
    return m;
  });
  manifests.set(dep, { at: Date.now(), m: null, p });
  return p;
}

/* ───────── sélection des morceaux ───────── */
export type ScopeSpec = { bbox?: BBox; insees?: string[]; idus?: string[]; near?: boolean };

/** `libre` : voisinage d'une parcelle autorisée, y compris de l'autre côté de la limite du département. */
export async function pickShards(spec: ScopeSpec, libre = false): Promise<{ manifest: Manifest; shard: ShardInfo }[]> {
  const out = new Map<string, { manifest: Manifest; shard: ShardInfo }>();
  const add = (manifest: Manifest, shard: ShardInfo) => out.set(`${manifest.dep}-${shard.id}`, { manifest, shard });
  const insees = new Set<string>([...(spec.insees ?? []), ...(spec.idus ?? []).map((i) => i.slice(0, 5))]);
  const ouvert = (dep: string) => libre || permis(dep);
  if (insees.size && ![...insees].some((i) => ouvert(depOf(i)))) throw new HorsZone(depOf([...insees][0]!));
  for (const insee of insees) {
    if (!ouvert(depOf(insee))) continue;
    const m = await manifestFor(depOf(insee));
    if (!m) continue;
    for (const s of m.shards) {
      const c = s.communes.find((x) => x.insee === insee);
      if (!c) continue;
      add(m, s);
    }
  }
  if (spec.bbox) {
    const bb = spec.bbox;
    const deps = Object.entries(departements as unknown as Record<string, BBox>).filter(([d, b]) => ouvert(d) && inter(bb, b, DEP_MARGIN)).map(([d]) => d);
    for (const dep of deps) {
      const m = await manifestFor(dep);
      if (!m) continue;
      for (const s of m.shards) if (inter(bb, s.bbox) && s.communes.some((c) => inter(bb, c.bbox))) add(m, s);
    }
  }
  if (out.size > MAX_SHARDS) throw new ScopeTooWide();
  return [...out.values()];
}

/** Répartit des parcelles dispersées en lots lisibles d'un coup (quelques morceaux chacun). Celles des départements non construits sont omises. */
export async function enLots(idus: string[], parLot = 4): Promise<string[][]> {
  if (!shardsEnabled()) return [idus];
  const parMorceau = new Map<string, string[]>();
  for (const idu of idus) {
    const insee = idu.slice(0, 5), dep = depOf(insee);
    const s = permis(dep) && (await manifestFor(dep))?.shards.find((x) => x.communes.some((c) => c.insee === insee));
    if (!s) continue;
    const k = `${dep}-${s.id}`;
    parMorceau.set(k, [...(parMorceau.get(k) ?? []), idu]);
  }
  const groupes = [...parMorceau.values()];
  return Array.from({ length: Math.ceil(groupes.length / parLot) }, (_, i) => groupes.slice(i * parLot, (i + 1) * parLot).flat());
}

/* ───────── téléchargement + décompression dans /tmp ───────── */
/** Espace temporaire momentanément saturé par d'autres requêtes : réessayer. */
export class ScopeBusy extends Error {
  constructor() { super("données momentanément saturées"); }
}

const BUDGET = Number(process.env.SHARDS_BUDGET_MB ?? 400) * 1e6; // /tmp fait 512 Mo sur Vercel
const inflight = new Map<string, Promise<string>>();
const pins = new Map<string, number>(); // morceaux utilisés par des requêtes en cours : jamais supprimés
let reserved = 0; // octets des téléchargements en cours
let waiters: (() => void)[] = [];

const shardPath = (m: Manifest, s: FileInfo) => path.join(CACHE_DIR, `${s.file.replace(/\.db\.br$/, "")}-${m.builtAt.replace(/\W/g, "")}.db`);

function pin(files: string[]) {
  for (const f of files) pins.set(f, (pins.get(f) ?? 0) + 1);
}
function unpin(files: string[]) {
  for (const f of files) {
    const n = (pins.get(f) ?? 1) - 1;
    if (n <= 0) pins.delete(f);
    else pins.set(f, n);
  }
  const w = waiters;
  waiters = [];
  w.forEach((r) => r());
}

function listCache() {
  try {
    return readdirSync(CACHE_DIR).map((f) => {
      const p = path.join(CACHE_DIR, f);
      const st = statSync(p);
      return { p, size: st.size, at: st.atimeMs, mt: st.mtimeMs };
    });
  } catch {
    return [];
  }
}

/** Libère de la place (morceaux les moins récemment utilisés, hors requêtes en cours) puis réserve `need` octets. */
async function makeRoom(need: number): Promise<void> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const files = listCache();
    // téléchargements interrompus : suppression après 3 min
    for (const x of files) if (x.p.endsWith(".part") && Date.now() - x.mt > 180_000) rmSync(x.p, { force: true });
    const dbs = files.filter((x) => x.p.endsWith(".db"));
    let total = reserved + dbs.reduce((t, x) => t + x.size, 0);
    if (total + need <= BUDGET) {
      reserved += need;
      return;
    }
    for (const x of dbs.filter((d) => !pins.has(d.p)).sort((a, b) => a.at - b.at)) {
      for (const [k, c] of wideClients) if (k === x.p) { c.close(); wideClients.delete(k); }
      for (const k of [...clients.keys()]) if (k.split("|").includes(x.p)) fermer(k);
      rmSync(x.p, { force: true });
      total -= x.size;
      if (total + need <= BUDGET) {
        reserved += need;
        return;
      }
    }
    if (Date.now() > deadline) throw new ScopeBusy();
    await new Promise<void>((res) => { waiters.push(res); setTimeout(res, 1000); });
  }
}

async function ensureShard(manifest: Manifest, shard: FileInfo): Promise<string> {
  const target = shardPath(manifest, shard);
  try {
    if (statSync(target).size === shard.raw) return target;
  } catch { /* à télécharger */ }
  let p = inflight.get(target);
  if (!p) {
    p = (async () => {
      mkdirSync(CACHE_DIR, { recursive: true });
      await makeRoom(shard.raw);
      const tmp = `${target}.${process.pid}.${Date.now()}.part`;
      const t0 = Date.now();
      try {
        const dir = process.env.DATA_SHARDS_DIR;
        let body: Readable;
        if (dir) body = createReadStream(path.join(dir, shard.file));
        else {
          const res = await fetch(`https://github.com/${repo()}/releases/download/data-${manifest.dep}/${shard.file}`, { redirect: "follow", signal: AbortSignal.timeout(60_000) });
          if (!res.ok || !res.body) throw new Error(`morceau ${shard.file} : HTTP ${res.status}`);
          body = Readable.fromWeb(res.body as never);
        }
        await pipeline(body, createBrotliDecompress(), createWriteStream(tmp));
        renameSync(tmp, target);
      } catch (e) {
        rmSync(tmp, { force: true });
        throw e;
      } finally {
        reserved -= shard.raw;
      }
      console.log(`[shards] ${shard.file} prêt (${Math.round(shard.raw / 1e6)} Mo) en ${Date.now() - t0} ms`);
      return target;
    })().finally(() => inflight.delete(target));
    inflight.set(target, p);
  }
  return p;
}

/** Épingle les morceaux (à l'abri de la suppression) puis garantit leur présence sur disque. */
async function acquire(picked: { manifest: Manifest; shard: FileInfo }[]): Promise<{ files: string[]; release: () => void }> {
  const targets = picked.map((p) => shardPath(p.manifest, p.shard));
  pin(targets);
  let released = false;
  const release = () => {
    if (!released) { released = true; unpin(targets); }
  };
  try {
    await Promise.all(picked.map((p) => ensureShard(p.manifest, p.shard)));
    const now = new Date();
    for (const f of targets) { try { utimesSync(f, now, now); } catch { /* ignore */ } }
    return { files: [...targets].sort(), release };
  } catch (e) {
    release();
    throw e;
  }
}

/* ───────── connexions (une vue unifiée quand plusieurs morceaux sont lus ensemble) ───────── */
const TABLES = ["parcelles", "idx_parcelles", "batiments", "idx_batiments", "bat_parcelle", "dvf_mutations", "dvf_mutation_parcelles", "dpe", "plu_zones", "idx_plu_zones", "permis", "permis_parcelles", "rnic_copros", "rnic_parcelles", "pm_parcelles", "pm_locaux", "loyers_communes", "vacance_communes"];
const clients = new Map<string, Promise<Client>>();

function fermer(key: string) {
  const c = clients.get(key);
  clients.delete(key);
  void c?.then((x) => x.close(), () => undefined);
}

function clientFor(files: string[]): Promise<Client> {
  const key = files.join("|");
  const hit = clients.get(key);
  clients.delete(key);
  const c = hit ?? ouvrir(files);
  clients.set(key, c); // en dernier : la plus récemment utilisée
  if (!hit) c.catch(() => clients.get(key) === c && clients.delete(key));
  // Au-delà de trois connexions, ferme les plus anciennes, jamais celle d'une requête en cours (ses morceaux sont épinglés)
  for (const k of [...clients.keys()]) {
    if (clients.size <= 3) break;
    if (k !== key && !k.split("|").some((f) => pins.has(f))) fermer(k);
  }
  return c;
}

async function ouvrir(files: string[]): Promise<Client> {
  if (files.length === 1) return createClient({ url: `file:${files[0]}` });
  const c = createClient({ url: ":memory:" });
  try {
    for (let i = 0; i < files.length; i++) await c.execute(`attach database '${files[i]!.replace(/'/g, "''")}' as s${i}`);
    for (const t of TABLES) {
      // Colonnes communes à tous les morceaux : un morceau reconstruit (colonne ajoutée) reste lisible avec un plus ancien
      let common: string[] | null = null;
      const having: number[] = [];
      for (let i = 0; i < files.length; i++) {
        const cols = (await c.execute(`pragma s${i}.table_info(${t})`)).rows.map((r) => String(r.name));
        if (!cols.length) continue; // table ajoutée depuis la construction de ce morceau
        having.push(i);
        common = common ? common.filter((x) => cols.includes(x)) : cols;
      }
      if (!having.length) continue;
      const list = common && common.length ? common.map((x) => `"${x}"`).join(", ") : "*";
      await c.execute(`create temp view ${t} as ${having.map((i) => `select ${list} from s${i}.${t}`).join(" union all ")}`);
    }
  } catch (e) {
    c.close();
    throw e;
  }
  return c;
}

/* ───────── vue large (fichiers « overview ») ───────── */
const wideClients = new Map<string, Client>();
const MAX_WIDE = 10;

function wideClient(file: string): Client {
  let c = wideClients.get(file);
  if (!c) wideClients.set(file, (c = createClient({ url: `file:${file}` })));
  return c;
}

/**
 * Exécute `fn` avec les fichiers de vue large des départements visibles, ou renvoie `null` si aucun n'est disponible
 * (données locales, ou département pas encore reconstruit). `land` ajoute les terrains nus.
 */
export async function withOverview<T>(bbox: BBox, land: boolean, fn: (files: { main: Client[]; land: Client[] }) => Promise<T>): Promise<T | null> {
  if (!shardsEnabled()) return null;
  const deps = Object.entries(departements as unknown as Record<string, BBox>).filter(([d, b]) => permis(d) && inter(bbox, b, DEP_MARGIN)).map(([d]) => d);
  const seen = (await Promise.all(deps.map(manifestFor))).filter((m): m is Manifest => Boolean(m?.overview && m.shards.some((s) => inter(bbox, s.bbox) && s.communes.some((c) => inter(bbox, c.bbox, 0.005)))));
  if (!seen.length) return null;
  if (seen.length > MAX_WIDE) throw new ScopeTooWide();
  const picked = seen.flatMap((manifest) => [{ manifest, shard: manifest.overview!, land: false }, ...(land && manifest.overviewLand ? [{ manifest, shard: manifest.overviewLand, land: true }] : [])]);
  const acq = await acquire(picked);
  try {
    const at = (l: boolean) => picked.filter((p) => p.land === l).map((p) => wideClient(shardPath(p.manifest, p.shard)));
    return await fn({ main: at(false), land: at(true) });
  } finally {
    acq.release();
  }
}

/* ───────── portée de requête ───────── */
const als = new AsyncLocalStorage<{ client: Client | null }>();

/** Client de la portée courante : `undefined` hors portée, `null` si la zone n'a aucune donnée. */
export const scopedClient = () => als.getStore()?.client;

/**
 * Exécute `fn` avec les données de la zone demandée : toutes les requêtes `query()` lisent alors les morceaux concernés.
 * Lève ScopeTooWide si la zone recouvre trop de morceaux, ScopeBusy si l'espace temporaire est momentanément saturé.
 */
export async function withData<T>(spec: ScopeSpec, fn: () => Promise<T>): Promise<T> {
  if (!shardsEnabled()) return fn();
  const picked = await pickShards(spec);
  if (!picked.length && spec.bbox && zone.getStore()) throw new HorsZone();
  if (!picked.length) return als.run({ client: null }, fn);
  let acq = await acquire(picked);
  try {
    // Fiche parcelle : on ajoute les morceaux voisins de la parcelle (ventes comparables, bâtiments à cheval sur deux morceaux)
    if (spec.near && spec.idus?.length) {
      try {
        const r = await (await clientFor(acq.files)).execute({ sql: "select lon, lat from parcelles where idu = ?", args: [spec.idus[0]!] });
        const lon = Number(r.rows[0]?.[0]), lat = Number(r.rows[0]?.[1]);
        if (Number.isFinite(lon) && Number.isFinite(lat)) {
          const extra = await pickShards({ bbox: [lon - 0.02, lat - 0.015, lon + 0.02, lat + 0.015] }, true);
          const all = new Map(picked.map((p) => [`${p.manifest.dep}-${p.shard.id}`, p]));
          for (const e of extra) all.set(`${e.manifest.dep}-${e.shard.id}`, e);
          if (all.size > picked.length && all.size <= MAX_SHARDS) {
            const next = await acquire([...all.values()]);
            acq.release();
            acq = next;
          }
        }
      } catch (e) {
        console.warn("[shards] voisins ignorés :", e instanceof Error ? e.message : e);
      }
    }
    const client = await clientFor(acq.files);
    return await als.run({ client }, fn);
  } finally {
    acq.release();
  }
}

/** Emprise d'une tuile XYZ. */
export function tileBBox(z: number, x: number, y: number): BBox {
  const n = 2 ** z;
  const lon = (xx: number) => (xx / n) * 360 - 180;
  const lat = (yy: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * yy) / n))) * 180) / Math.PI;
  return [lon(x), lat(y + 1), lon(x + 1), lat(y)];
}
