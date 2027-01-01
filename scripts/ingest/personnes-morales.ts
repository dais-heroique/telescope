import { asyncBufferFromFile, parquetMetadataAsync, parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { cachePath, download } from "./lib/download";
import { db, trackRun } from "./lib/db";
import { resolveResource } from "./lib/datagouv";
import { buildIdu, inseeFromDgfip } from "../../src/lib/data/parsers";
import { droitRank } from "../../src/lib/parcelle/droits";

type PmRow = {
  departement: string; code_insee: string; section: string; numero_parcelle: number; prefixe: string | null;
  code_droit: string | null; numero_siren: string | null; denomination: string | null; forme_juridique_libelle: string | null; groupe_personne_libelle: string | null; millesime?: number;
};

const COLUMNS = ["millesime", "departement", "code_insee", "section", "numero_parcelle", "prefixe", "code_droit", "numero_siren", "denomination", "forme_juridique_libelle", "groupe_personne_libelle"];

interface Entry { idu: string; siren: string; droit: string | null; denomination: string | null; forme: string | null; groupe: string | null; nb: number }

/** Lit un fichier national (Parquet) et ne garde que le département : une ligne par bien × société, avec son droit le plus fort. */
async function readDep(dep: string, title: RegExp, dest: string): Promise<{ rows: Entry[]; millesime: number | null; url: string }> {
  const r = await resolveResource("fichiers-des-locaux-et-des-parcelles-des-personnes-morales-version-unifiee", (x) => title.test(x.title));
  const file = await download(r.url, cachePath("national", dest));
  const buf = await asyncBufferFromFile(file);
  const metadata = await parquetMetadataAsync(buf);
  const map = new Map<string, Entry>();
  let offset = 0;
  let millesime: number | null = null;
  for (const rg of metadata.row_groups) {
    const n = Number(rg.num_rows);
    const rows = (await parquetReadObjects({ file: buf, metadata, compressors, columns: COLUMNS, rowStart: offset, rowEnd: offset + n })) as PmRow[];
    offset += n;
    for (const x of rows) {
      if (x.departement !== dep || !x.numero_siren) continue;
      millesime = Math.max(millesime ?? 0, Number(x.millesime ?? 0)) || null;
      const idu = buildIdu(inseeFromDgfip(x.code_insee), x.section, x.numero_parcelle, x.prefixe);
      const key = `${idu}|${x.numero_siren}`;
      const prev = map.get(key);
      if (prev) prev.nb++;
      if (!prev) map.set(key, { idu, siren: x.numero_siren, droit: x.code_droit, denomination: x.denomination, forme: x.forme_juridique_libelle, groupe: x.groupe_personne_libelle, nb: 1 });
      else if (droitRank(x.code_droit) < droitRank(prev.droit)) prev.droit = x.code_droit;
    }
  }
  return { rows: [...map.values()], millesime, url: r.url };
}

/**
 * DGFiP — Fichiers des parcelles ET des locaux des personnes morales (version unifiée, Parquet ZSTD, France entière).
 * Le « code droit » dit à quel titre la société est inscrite (propriétaire, usufruitier, bail de longue durée, gestionnaire, syndic…) :
 * il est conservé, sinon un gestionnaire ou un locataire serait présenté comme propriétaire. Aucune personne physique dans ces fichiers.
 */
export async function ingestPersonnesMorales(dep: string) {
  return trackRun("personnes_morales", dep, async () => {
    const sql = db();
    let total = 0;
    let ref = "";
    for (const f of [
      { table: "pm_parcelles", title: /^parcelles_personnes_morales_latest/i, dest: "parcelles-personnes-morales-latest.parquet" },
      { table: "pm_locaux", title: /^locaux_personnes_morales_latest/i, dest: "locaux-personnes-morales-latest.parquet" },
    ]) {
      const { rows, millesime, url } = await readDep(dep, f.title, f.dest);
      await sql.unsafe(`delete from ${f.table} where dep = $1`, [dep]);
      const locaux = f.table === "pm_locaux";
      for (let i = 0; i < rows.length; i += 5000) {
        const b = rows.slice(i, i + 5000);
        await sql.unsafe(
          `insert into ${f.table} (idu, siren, dep, droit, denomination, forme_juridique, groupe_personne, millesime${locaux ? ", nb" : ""})
           select x.idu, x.siren, $1, x.droit, x.denomination, x.forme, x.groupe, $2::int${locaux ? ", x.nb" : ""}
           from unnest($3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::int[]) as x(idu, siren, droit, denomination, forme, groupe, nb)
           on conflict do nothing`,
          [dep, millesime, b.map((x) => x.idu), b.map((x) => x.siren), b.map((x) => x.droit), b.map((x) => x.denomination), b.map((x) => x.forme), b.map((x) => x.groupe), b.map((x) => x.nb)] as never[],
        );
      }
      total += rows.length;
      ref += `${f.table} ${millesime ?? "?"} ${url} `;
    }
    return { rows: total, sourceRef: ref.trim() };
  });
}
