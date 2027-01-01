import { Readable } from "node:stream";
import { copyCsvToStaging } from "./lib/copy";
import { db, trackRun } from "./lib/db";
import { listResources, resolveResource } from "./lib/datagouv";

const FILES: { type: "appartement" | "appartement_t1_t2" | "appartement_t3_plus" | "maison"; match: RegExp }[] = [
  { type: "appartement", match: /^Indicateurs de loyer appartement$/i },
  { type: "appartement_t1_t2", match: /appartement de 1 ou 2/i },
  { type: "appartement_t3_plus", match: /appartement de 3 pi/i },
  { type: "maison", match: /^Indicateurs de loyer maison$/i },
];
const slug = (year: number) => `carte-des-loyers-indicateurs-de-loyers-dannonce-par-commune-en-${year}`;

/** Dernière édition publiée (une par an, en décembre) : année en cours, sinon la précédente. */
async function latestYear(): Promise<number> {
  const now = new Date().getFullYear();
  for (const y of [now, now - 1, now - 2]) {
    const r = await fetch(`https://www.data.gouv.fr/api/1/datasets/${slug(y)}/`).catch(() => null);
    if (!r?.ok) continue;
    const titles = ((await r.json()) as { resources: { title: string; format: string }[] }).resources;
    if (FILES.every((f) => titles.some((t) => f.match.test(t.title) && t.format === "csv"))) return y;
  }
  throw new Error("carte des loyers introuvable");
}

/** Carte des loyers, dernière édition (Latin-1, séparateur `;`, décimale `,`). Données nationales, filtrées par département. */
export async function ingestLoyers(dep: string) {
  return trackRun("loyers", dep, async () => {
    const sql = db();
    let total = 0;
    const year = await latestYear();
    await sql`delete from loyers_communes where insee like ${dep + "%"}`;
    for (const f of FILES) {
      const r = await resolveResource(slug(year), (x) => f.match.test(x.title) && x.format === "csv");
      const res = await fetch(r.url);
      if (!res.ok || !res.body) throw new Error(`loyers ${f.type}: HTTP ${res.status}`);
      await copyCsvToStaging(sql, "stg_loyers", Readable.fromWeb(res.body as never), {
        delimiter: ";", encoding: "latin1", select: ["INSEE_C", "DEP", "loypredm2", "lwr.IPm2", "upr.IPm2", "TYPPRED"],
        filter: (row) => row.DEP === dep,
      });
      await sql.unsafe(
        `insert into loyers_communes (insee, type_bien, loyer_m2, loyer_m2_min, loyer_m2_max, fiabilite, annee)
         select "INSEE_C", $1, replace("loypredm2", ',', '.')::numeric, replace("lwr.IPm2", ',', '.')::numeric, replace("upr.IPm2", ',', '.')::numeric, "TYPPRED", ${year}
         from stg_loyers where "loypredm2" <> '' on conflict do nothing`,
        [f.type],
      );
      const [{ n }] = await sql.unsafe<{ n: string }[]>(`select count(*) n from stg_loyers`);
      total += Number(n);
    }
    await sql`drop table if exists stg_loyers`;
    return { rows: total, sourceRef: `carte des loyers ${year}` };
  });
}

/**
 * Colonnes de l'édition : le fichier de juin 2026 va de « ff_pp_total_20 » à « ff_pp_total_25 » et gagne une année à chaque parution.
 * On prend la dernière année pour laquelle le parc ET les logements vacants sont donnés ; « 25 » décrit la situation au 1er janvier 2024.
 */
export function colonnesVacance(cols: string[]): { commune: string; total: string; vacants: string; annee: number } {
  const commune = cols.find((c) => /^CODGEO_\d\d$/.test(c));
  const an = cols.flatMap((c) => /^ff_pp_total_(\d\d)$/.exec(c)?.[1] ?? []).filter((x) => cols.includes(`pp_vacant_${x}`)).sort().at(-1);
  if (!commune || !an) throw new Error(`LOVAC : colonnes inattendues (${cols.join(", ")})`);
  return { commune, total: `ff_pp_total_${an}`, vacants: `pp_vacant_${an}`, annee: 2000 + Number(an) - 1 };
}

/**
 * LOVAC agrégé communal (open data, Latin-1). « s » = secret statistique.
 * Taux de vacance = logements vacants du parc privé / parc privé, à la même date de référence.
 */
export async function ingestVacance(dep: string) {
  return trackRun("vacance", dep, async () => {
    const sql = db();
    // identifiant du jeu de données, et non son nom, qui change à chaque édition
    const r = (await listResources("61816c6e23197bb34835228e")).find((x) => /Communes.*\.csv$/i.test(x.title));
    if (!r) throw new Error("LOVAC : fichier des communes introuvable");
    const res = await fetch(r.url);
    if (!res.ok || !res.body) throw new Error(`LOVAC: HTTP ${res.status}`);
    const n = await copyCsvToStaging(sql, "stg_lovac", Readable.fromWeb(res.body as never), { delimiter: ";", encoding: "latin1", filter: (row) => row.DEP === dep });
    const c = colonnesVacance((await sql<{ column_name: string }[]>`select column_name from information_schema.columns where table_name = 'stg_lovac'`).map((x) => x.column_name));
    await sql`delete from vacance_communes where insee like ${dep + "%"}`;
    await sql`
      insert into vacance_communes (insee, annee, logements_total, logements_vacants, taux_vacance)
      select insee, ${c.annee}, total, vacants, case when total > 0 then round(100 * vacants::numeric / total, 2) end
      from (select ${sql(c.commune)} as insee, nullif(nullif(${sql(c.total)}, 's'), '')::int as total, nullif(nullif(${sql(c.vacants)}, 's'), '')::int as vacants from stg_lovac) x
      on conflict (insee) do update set annee = excluded.annee, taux_vacance = excluded.taux_vacance, logements_total = excluded.logements_total, logements_vacants = excluded.logements_vacants`;
    await sql`drop table if exists stg_lovac`;
    return { rows: n, sourceRef: r.url };
  });
}
