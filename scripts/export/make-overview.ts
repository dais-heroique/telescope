/**
 * Fabrique le fichier « vue large » d'un département (voir src/lib/server/overview-schema.ts).
 *   npx tsx scripts/export/make-overview.ts --dep=74 --shards=<dossier avec manifest-74.json et 74-*.db.br>
 * Outil de développement : lit des morceaux déjà publiés (sans terrains nus), écrit overview-74.db.br et complète le manifeste.
 * make-shards.ts appelle aussi buildOverview() : une reconstruction complète produit les deux d'un coup.
 */
import { createClient, type Client } from "@libsql/client";
import { createReadStream, createWriteStream, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { constants, createBrotliCompress, createBrotliDecompress } from "node:zlib";
import { simplifyGeom } from "../../src/lib/geo/simplify";
import { decodeGeom, encodeGeom } from "../../src/lib/geo/codec";
import { LAND_TABLES, OVERVIEW_TABLES, OV_EXTENT, OV_USAGES, ovKey } from "../../src/lib/server/overview-schema";

const WORLD = 4096 * OV_EXTENT; // largeur du monde en unités de position (tuiles z12 × 4096)
const PLU_TOLERANCE = 0.00008; // ≈ 6–9 m : invisible jusqu'au zoom 13

const wx = (lon: number) => Math.floor(((lon + 180) / 360) * WORLD);
const wy = (lat: number) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * WORLD);
};

/** Attribue les clés (tuile z12 + rang dans la tuile). */
class Keys {
  private seq = new Map<number, number>();
  next(lon: number, lat: number): [k: number, px: number, py: number] {
    const x = wx(lon), y = wy(lat);
    const base = ovKey(Math.floor(x / OV_EXTENT), Math.floor(y / OV_EXTENT));
    const n = this.seq.get(base) ?? 0;
    this.seq.set(base, n + 1);
    return [base + n, x % OV_EXTENT, y % OV_EXTENT];
  }
}

type Cell = string | number | null | Uint8Array;

async function insert(db: Client, table: string, ncol: number, rows: Cell[][]) {
  const per = Math.max(1, Math.floor(900 / ncol));
  const stmts = [];
  for (let i = 0; i < rows.length; i += per) {
    const part = rows.slice(i, i + per);
    stmts.push({ sql: `insert or ignore into ${table} values ${part.map(() => `(${Array(ncol).fill("?").join(",")})`).join(",")}`, args: part.flat() });
  }
  if (stmts.length) await db.batch(stmts, "write");
}

const int = (v: unknown) => (v === null || v === undefined ? null : Math.round(Number(v)));
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

/** `sources` : bases à lire (morceaux ou base complète) ; `where` restreint les parcelles. Renvoie les tailles brute et compressée. */
export async function buildOverview(sources: string[], outFile: string, where = "1 = 1", dep?: string): Promise<{ raw: number; size: number }> {
  const tmp = `${outFile}.tmp`;
  rmSync(tmp, { force: true });
  const db = createClient({ url: `file:${tmp}` });
  await db.execute("pragma journal_mode = off");
  await db.executeMultiple(OVERVIEW_TABLES);
  const kp = new Keys(), kv = new Keys(), kd = new Keys(), kc = new Keys();
  const pmIds = new Map<string, number>();
  const zones = new Set<string>();
  const onlyDep = dep ? ` and dep = '${dep.replace(/\W/g, "")}'` : "";
  for (const file of sources) {
    const src = createClient({ url: `file:${file}` });
    const all = async (sql: string) => (await src.execute(sql)).rows as unknown as unknown[][];
    const keyOf = new Map<string, number>();
    const pmNew: Cell[][] = [];
    const ps: Cell[][] = [];
    for (const r of await all(`select idu, lon, lat, contenance, emprise_bati, surface_libre, usage_principal, annee_construction, nb_logements, last_sale_price, last_sale_prix_m2,
        last_sale_date, dpe_latest, plu_type, is_pm, pm_denomination, pm_forme, pm_groupe, is_copro, score, is_passoire, is_divisible, is_monopropriete, is_dent_creuse
        from parcelles where lon is not null and lat is not null and ${where}${onlyDep}`)) {
      const [k, px, py] = kp.next(Number(r[1]), Number(r[2]));
      keyOf.set(String(r[0]), k);
      let pm: number | null = null;
      if (Number(r[14])) {
        const key = `${r[15] ?? ""}\u0001${r[16] ?? ""}\u0001${r[17] ?? ""}`;
        pm = pmIds.get(key) ?? null;
        if (pm === null) {
          pm = pmIds.size + 1;
          pmIds.set(key, pm);
          pmNew.push([pm, str(r[15]), str(r[16]), str(r[17])]);
        }
      }
      const u = OV_USAGES.indexOf(String(r[6])) + 1;
      ps.push([k, px, py, int(r[3]), int(r[4]), int(r[5]), u || null, int(r[7]), int(r[8]), int(r[9]), int(r[10]), str(r[11]), str(r[12]), str(r[13]), int(r[14]), pm, int(r[18]), int(r[19]), int(r[20]), int(r[21]), int(r[22]), int(r[23])]);
    }
    await insert(db, "pmd", 4, pmNew);
    await insert(db, "p", 22, ps);

    const pts = async (table: string, keys: Keys, sql: string, ncol: number) => {
      const out: Cell[][] = [];
      for (const r of await all(sql)) {
        const [k, px, py] = keys.next(Number(r[0]), Number(r[1]));
        out.push([k, px, py, keyOf.get(String(r[2])) ?? null, ...(ncol > 4 ? [str(r[3])] : [])]);
      }
      await insert(db, table, ncol, out);
    };
    const d = dep ? ` and m.dep = '${dep.replace(/\W/g, "")}'` : "";
    await pts("ventes", kv, `select m.lon, m.lat, min(l.idu), m.date_mutation from dvf_mutations m left join dvf_mutation_parcelles l on l.id_mutation = m.id_mutation where m.lon is not null and m.valeur_fonciere > 0${d} group by m.id_mutation`, 5);
    await pts("permis", kd, `select m.lon, m.lat, min(l.idu), m.date_autorisation from permis m left join permis_parcelles l on l.num_dau = m.num_dau where m.lon is not null${d} group by m.num_dau`, 5);
    await pts("copros", kc, `select m.lon, m.lat, min(l.idu) from rnic_copros m left join rnic_parcelles l on l.numero = m.numero where m.lon is not null${d} group by m.numero`, 4);

    const zs: Cell[][] = [];
    for (const r of await all("select gid, typezone, libelle, substr(libelong, 1, 160), geom from plu_zones")) {
      const gid = String(r[0]);
      if (zones.has(gid)) continue;
      zones.add(gid);
      const g = simplifyGeom(decodeGeom(r[4] as ArrayBuffer), PLU_TOLERANCE);
      if (g.coordinates.length) zs.push([gid, str(r[1]), str(r[2]), str(r[3]), encodeGeom(g)]);
    }
    await insert(db, "plu_zones", 5, zs);
    await insert(db, "idx_plu_zones", 4, (await all("select z, tx, ty, id from idx_plu_zones")).map((r) => [Number(r[0]), Number(r[1]), Number(r[2]), String(r[3])]));
    src.close();
  }
  return finish(db, tmp, outFile);
}

/** Terrains nus : position, surface et zone PLU seulement (≈ 20 octets par parcelle). */
export async function buildLandOverview(sources: string[], outFile: string, where: string, dep?: string): Promise<{ raw: number; size: number }> {
  const tmp = `${outFile}.tmp`;
  rmSync(tmp, { force: true });
  const db = createClient({ url: `file:${tmp}` });
  await db.execute("pragma journal_mode = off");
  await db.executeMultiple(LAND_TABLES);
  const keys = new Keys();
  for (const file of sources) {
    const src = createClient({ url: `file:${file}` });
    const r = await src.execute(`select lon, lat, contenance, surface_libre, plu_type from parcelles where lon is not null and lat is not null and ${where}${dep ? ` and dep = '${dep.replace(/\W/g, "")}'` : ""}`);
    await insert(db, "t", 6, r.rows.map((x) => {
      const c = int(x[2]), l = int(x[3]);
      return [...keys.next(Number(x[0]), Number(x[1])), c, l === c ? null : l, str(x[4])];
    }));
    src.close();
  }
  return finish(db, tmp, outFile);
}

async function finish(db: Client, tmp: string, outFile: string): Promise<{ raw: number; size: number }> {
  await db.execute("vacuum");
  db.close();
  const raw = statSync(tmp).size;
  await pipeline(createReadStream(tmp), createBrotliCompress({ params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: raw } }), createWriteStream(`${outFile}.part`));
  rmSync(tmp);
  renameSync(`${outFile}.part`, outFile);
  return { raw, size: statSync(outFile).size };
}

async function main() {
  const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];
  const dep = arg("dep") ?? "74";
  const dir = arg("shards") ?? "out/shards";
  const mf = path.join(dir, `manifest-${dep}.json`);
  const manifest = JSON.parse(readFileSync(mf, "utf8")) as { shards: { file: string }[]; overview?: unknown; overviewLand?: unknown };
  const work = path.join(dir, `.work-${dep}`);
  mkdirSync(work, { recursive: true });
  const files = await Promise.all(manifest.shards.map(async (s) => {
    const f = path.join(work, s.file.replace(/\.br$/, ""));
    await pipeline(createReadStream(path.join(dir, s.file)), createBrotliDecompress(), createWriteStream(f));
    return f;
  }));
  const file = `overview-${dep}.db.br`;
  const t0 = Date.now();
  const { raw, size } = await buildOverview(files, path.join(dir, file));
  const land = `overview-${dep}-terrains.db.br`;
  manifest.overviewLand = { file: land, ...(await buildLandOverview(files, path.join(dir, land), "0 = 1")) };
  rmSync(work, { recursive: true, force: true });
  manifest.overview = { file, raw, size };
  writeFileSync(mf, JSON.stringify(manifest));
  console.log(`✔ ${file} : ${(raw / 1e6).toFixed(1)} Mo → ${(size / 1e6).toFixed(1)} Mo (${Math.round((Date.now() - t0) / 1000)} s)`);
}

if (process.argv[1]?.endsWith("make-overview.ts")) main().catch((e) => { console.error(e); process.exit(1); });
