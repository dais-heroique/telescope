import { OWNER_CODES } from "../../src/lib/parcelle/droits";
import { DETECTION } from "../../config/scoring";
import { db, trackRun } from "./lib/db";

/**
 * Précalcule `parcel_features` (une ligne par parcelle) à partir des tables importées.
 * Idempotent : upsert complet des colonnes de features ; les colonnes de score/détections ne sont pas touchées ici.
 * Notes de méthode : docs/decisions.md (clés de répartition bâti ↔ parcelle, définition de la passoire, voisinage de permis).
 */
export async function buildFeatures(dep: string) {
  return trackRun("features", dep, async () => {
    const sql = db();
    if (!/^(\d{2}|2[AB]|97\d)$/.test(dep)) throw new Error(`code département invalide : ${dep}`);
    // `dep` est validé ci-dessus : l'interpolation littérale est sûre (les CREATE TABLE AS n'acceptent pas les paramètres liés).
    const q = (text: string) => sql.unsafe(text.replaceAll("$1", `'${dep}'`));

    // ── Bâti : un groupe de bâtiments rattaché à N parcelles est réparti à parts égales ──
    await q(`drop table if exists t_bat`);
    await q(`create temp table t_bat as
      select bp.idu,
             count(*)::int as nb,
             sum(coalesce(b.surface_sol, 0) / nl.n) as emprise,
             min(nullif(b.annee_construction, 0)) as annee,
             round(sum(coalesce(b.nb_log, 0)::numeric / nl.n))::int as nb_log,
             max(b.nb_niveau) as niveaux,
             max(b.hauteur_max) as hauteur,
             (array_agg(b.usage_principal order by b.surface_sol desc nulls last))[1] as usage,
             bool_or(b.rnic_numero is not null) as copro,
             max(b.rnic_numero) as copro_numero,
             max(b.rnic_nb_lots) as copro_lots
      from bat_parcelle bp
      join batiments b on b.bg_id = bp.bg_id
      join (select bg_id, count(*) n from bat_parcelle where dep = $1 group by bg_id) nl on nl.bg_id = bp.bg_id
      where bp.dep = $1 group by bp.idu`);
    await q(`create index on t_bat (idu)`);

    // ── Bâti du cadastre : surface réellement couverte sur chaque parcelle. La BDNB oublie des annexes et des constructions récentes,
    //    et n'existe pas outre-mer : sans ce contrôle, un terrain bâti passerait pour nu. (< 5 m² : débord d'un mur voisin, ignoré) ──
    await q(`drop table if exists t_cad`);
    await q(`create temp table t_cad as
      select idu, count(*)::int as nb, sum(m2) as emprise from (
        select p.idu, st_area(case when st_coveredby(c.geom_3857, p.geom_3857) then c.geom_3857 else st_intersection(c.geom_3857, p.geom_3857) end) * cos(radians(st_y(p.pt))) ^ 2 as m2
        from cad_batiments c join parcelles p on p.dep = $1 and st_intersects(c.geom_3857, p.geom_3857)
        where c.dep = $1
      ) x where m2 >= 5 group by idu`);
    await q(`create index on t_cad (idu)`);

    // ── Copropriétés RNIC (rattachement par référence cadastrale) ──
    await q(`drop table if exists t_copro`);
    await q(`create temp table t_copro as
      select rp.idu, min(rp.numero) as numero, max(c.nb_lots) as nb_lots
      from rnic_parcelles rp join rnic_copros c on c.numero = rp.numero where rp.dep = $1 group by rp.idu`);
    await q(`create index on t_copro (idu)`);

    // ── Personnes morales : seuls les vrais propriétaires (ni gestionnaire, ni syndic, ni locataire de longue durée) ;
    //    propriétaire « principal » = pleine propriété d'abord, puis privé avant public, puis SIREN ──
    await q(`drop table if exists t_pm`);
    await q(`create temp table t_pm as
      select idu, count(distinct siren)::int as n,
             (array_agg(siren order by (droit is distinct from 'P') asc, (groupe_personne is distinct from 'personnes morales non remarquables') asc, siren))[1] as siren,
             (array_agg(denomination order by (droit is distinct from 'P') asc, (groupe_personne is distinct from 'personnes morales non remarquables') asc, siren))[1] as denomination,
             (array_agg(forme_juridique order by (droit is distinct from 'P') asc, (groupe_personne is distinct from 'personnes morales non remarquables') asc, siren))[1] as forme,
             (array_agg(groupe_personne order by (droit is distinct from 'P') asc, (groupe_personne is distinct from 'personnes morales non remarquables') asc, siren))[1] as groupe
      from (
        -- bien de l'État confié à un gestionnaire (code Z) : le propriétaire est l'État, pas le gestionnaire
        select idu, droit, case when droit = 'Z' then 'ETAT' else siren end as siren, case when droit = 'Z' then 'État' else denomination end as denomination,
               case when droit = 'Z' then null else forme_juridique end as forme_juridique, case when droit = 'Z' then 'État' else groupe_personne end as groupe_personne
        from pm_parcelles where dep = $1 and (droit is null or droit = 'Z' or droit in (${OWNER_CODES.map((c) => `'${c}'`).join(",")}))
      ) x group by idu`);
    await q(`create index on t_pm (idu)`);

    // ── Ventes (DVF) : on ne retient que les ventes (hors échanges, expropriations, adjudications) ──
    await q(`drop table if exists t_sales`);
    await q(`create temp table t_sales as
      select distinct on (mp.idu) mp.idu, count(*) over (partition by mp.idu)::int as n,
             m.date_mutation as d, m.valeur_fonciere as price, m.prix_m2, m.type_principal
      from dvf_mutation_parcelles mp join dvf_mutations m on m.id_mutation = mp.id_mutation
      where mp.dep = $1 and m.nature in ('Vente', 'Vente en l''état futur d''achèvement') and m.valeur_fonciere > 0
      order by mp.idu, m.date_mutation desc`);
    await q(`create index on t_sales (idu)`);

    // ── DPE (10 ans de validité) : « passoire » = au moins un DPE F ou G valide. Une maison rénovée garde son ancien DPE dans la base :
    //    il ne compte plus dès qu'un plus récent existe pour la même maison (même adresse, surface à 10 % près). En immeuble, deux
    //    appartements identiques ne se distinguent pas : tous les DPE comptent. Même règle dans la fiche (src/lib/parcelle/dpe.ts) ──
    await q(`drop table if exists t_dpe`);
    await q(`create temp table t_dpe as
      select idu, count(*)::int as n,
             (array_agg(etiquette_dpe order by date_dpe desc nulls last))[1] as latest,
             max(date_dpe) as latest_date,
             max(etiquette_dpe) filter (where valable) as worst,
             coalesce(bool_or(etiquette_dpe in ('F','G')) filter (where valable), false) as passoire,
             avg(conso_m2_ep) filter (where valable) as conso
      from (
        select x.*, x.date_dpe >= current_date - interval '10 years' and not (x.type_batiment = 'maison' and exists (
          select 1 from dpe y where y.idu = x.idu and y.kind in ('existant', 'neuf') and y.type_batiment = 'maison' and y.id_ban is not distinct from x.id_ban
            and (y.date_dpe, y.numero_dpe) > (x.date_dpe, x.numero_dpe) and abs(y.surface - x.surface) <= 0.1 * x.surface)) as valable
        from dpe x where x.dep = $1 and x.idu is not null and x.kind in ('existant', 'neuf')
      ) d group by idu`);
    await q(`create index on t_dpe (idu)`);

    // ── PLU : zone contenant le point intérieur de la parcelle (la plus petite en cas de chevauchement) ──
    await q(`drop table if exists t_plu`);
    await q(`create temp table t_plu as
      select distinct on (p.idu) p.idu, z.typezone, z.libelle
      from parcelles p join plu_zones z on z.dep = $1 and st_covers(z.geom, p.pt)
      where p.dep = $1 order by p.idu, st_area(z.geom) asc`);
    await q(`create index on t_plu (idu)`);

    // ── Permis : 5 ans sur la parcelle ; voisinage = permis des 3 dernières années dans les cellules 3×3 de 300 m (3857) ──
    await q(`drop table if exists t_permis`);
    await q(`create temp table t_permis as
      select pp.idu, count(distinct pe.num_dau)::int as n, max(pe.date_autorisation) as last_date
      from permis_parcelles pp join permis pe on pe.num_dau = pp.num_dau
      where pp.dep = $1 and pe.date_autorisation >= current_date - interval '5 years' and pe.type_dau in ('PC','DP','PA','PD')
      group by pp.idu`);
    await q(`create index on t_permis (idu)`);
    await q(`drop table if exists t_permis_cells`);
    await q(`create temp table t_permis_cells as
      select floor(st_x(st_transform(p.pt, 3857)) / 300)::int cx, floor(st_y(st_transform(p.pt, 3857)) / 300)::int cy, count(distinct pp.num_dau)::int n
      from permis_parcelles pp join permis pe on pe.num_dau = pp.num_dau join parcelles p on p.idu = pp.idu
      where pp.dep = $1 and pe.date_autorisation >= current_date - interval '3 years'
      group by 1, 2`);
    await q(`create index on t_permis_cells (cx, cy)`);

    // ── Adresse : dernier DPE géocodé (BAN complète) sinon dernière vente DVF ──
    await q(`drop table if exists t_addr`);
    await q(`create temp table t_addr as
      select distinct on (idu) idu, adr from (
        select idu, adresse as adr, date_dpe as d, 1 as pr from dpe where dep = $1 and idu is not null and adresse is not null
        union all
        select mp.idu, m.adresse, m.date_mutation, 2 from dvf_mutation_parcelles mp join dvf_mutations m using (id_mutation)
        where mp.dep = $1 and m.adresse is not null
      ) x order by idu, pr, d desc nulls last`);
    await q(`create index on t_addr (idu)`);

    // ── Upsert des features ──
    await q(`insert into parcel_features (
        idu, dep, insee, contenance, nb_batiments, emprise_bati, surface_libre, annee_construction, nb_logements, nb_niveaux, hauteur_max, usage_principal, adresse,
        is_copro, copro_numero, copro_nb_lots, is_pm, pm_count, pm_siren, pm_denomination, pm_forme, pm_groupe,
        nb_ventes, last_sale_date, last_sale_price, last_sale_prix_m2, last_sale_type, hold_years,
        nb_dpe, dpe_latest, dpe_latest_date, dpe_worst, is_passoire, dpe_conso_m2,
        plu_type, plu_libelle, nb_permis_5y, last_permis_date, nb_permis_proches, computed_at)
      select p.idu, p.dep, p.insee, p.contenance,
        coalesce(b.nb, cad.nb, 0), round(coalesce(cad.emprise, b.emprise)::numeric, 1),
        case when p.contenance is not null then greatest(p.contenance - coalesce(cad.emprise, b.emprise, 0), 0) end,
        b.annee, b.nb_log, b.niveaux, b.hauteur, b.usage, ad.adr,
        (c.idu is not null or coalesce(b.copro, false)), coalesce(c.numero, b.copro_numero), coalesce(c.nb_lots, b.copro_lots),
        (m.idu is not null), coalesce(m.n, 0), m.siren, m.denomination, m.forme, m.groupe,
        coalesce(s.n, 0), s.d, s.price, s.prix_m2, s.type_principal,
        case when s.d is not null then round(((current_date - s.d) / 365.25)::numeric, 1) end,
        coalesce(d.n, 0), d.latest, d.latest_date, d.worst, coalesce(d.passoire, false), round(d.conso::numeric, 0),
        z.typezone, z.libelle, coalesce(pm.n, 0), pm.last_date,
        coalesce((select sum(pc.n) from t_permis_cells pc
                  where pc.cx between floor(st_x(st_transform(p.pt, 3857)) / 300)::int - 1 and floor(st_x(st_transform(p.pt, 3857)) / 300)::int + 1
                    and pc.cy between floor(st_y(st_transform(p.pt, 3857)) / 300)::int - 1 and floor(st_y(st_transform(p.pt, 3857)) / 300)::int + 1), 0),
        now()
      from parcelles p
      left join t_bat b on b.idu = p.idu
      left join t_cad cad on cad.idu = p.idu
      left join t_copro c on c.idu = p.idu
      left join t_pm m on m.idu = p.idu
      left join t_sales s on s.idu = p.idu
      left join t_dpe d on d.idu = p.idu
      left join t_plu z on z.idu = p.idu
      left join t_permis pm on pm.idu = p.idu
      left join t_addr ad on ad.idu = p.idu
      where p.dep = $1
      on conflict (idu) do update set
        insee = excluded.insee, contenance = excluded.contenance, nb_batiments = excluded.nb_batiments, emprise_bati = excluded.emprise_bati,
        surface_libre = excluded.surface_libre, annee_construction = excluded.annee_construction, nb_logements = excluded.nb_logements,
        nb_niveaux = excluded.nb_niveaux, hauteur_max = excluded.hauteur_max, usage_principal = excluded.usage_principal, adresse = excluded.adresse,
        is_copro = excluded.is_copro, copro_numero = excluded.copro_numero, copro_nb_lots = excluded.copro_nb_lots,
        is_pm = excluded.is_pm, pm_count = excluded.pm_count, pm_siren = excluded.pm_siren, pm_denomination = excluded.pm_denomination,
        pm_forme = excluded.pm_forme, pm_groupe = excluded.pm_groupe, nb_ventes = excluded.nb_ventes, last_sale_date = excluded.last_sale_date,
        last_sale_price = excluded.last_sale_price, last_sale_prix_m2 = excluded.last_sale_prix_m2, last_sale_type = excluded.last_sale_type,
        hold_years = excluded.hold_years, nb_dpe = excluded.nb_dpe, dpe_latest = excluded.dpe_latest, dpe_latest_date = excluded.dpe_latest_date,
        dpe_worst = excluded.dpe_worst, is_passoire = excluded.is_passoire, dpe_conso_m2 = excluded.dpe_conso_m2, plu_type = excluded.plu_type,
        plu_libelle = excluded.plu_libelle, nb_permis_5y = excluded.nb_permis_5y, last_permis_date = excluded.last_permis_date,
        nb_permis_proches = excluded.nb_permis_proches, computed_at = now()`);

    await detections(q, dep);
    await communeStats(q);
    await sql`analyze parcel_features`;
    const [{ n }] = await sql<{ n: string }[]>`select count(*) n from parcel_features where dep = ${dep}`;
    return { rows: Number(n) };
  });
}

/**
 * Détections « marchands de biens » (seuils : config/scoring.ts → DETECTION). Contrôles géométriques en mètres :
 * géométries 3857 corrigées par k = cos(latitude). Emprise bâtie réelle = bâtiments du cadastre ∪ BDNB.
 * Validées par échantillonnage visuel sur photo aérienne (voir scripts/ingest/features.ts, historique git).
 */
async function detections(q: (text: string) => Promise<unknown>, dep: string) {
  const D = DETECTION;
  const T = (name: string) => `x_${name}_${dep.toLowerCase()}`; // tables de travail (dep validé)
  const privateOrNone = `(f.pm_groupe is null or f.pm_groupe = 'personnes morales non remarquables')`;

  // Emprise bâtie réelle des parcelles susceptibles d'être concernées (zone U/AU, 400 m² à 2 ha)
  await q(`drop table if exists ${T("bati")}`);
  await q(`create unlogged table ${T("bati")} as
    select p.idu, st_union(st_intersection(b.g, p.geom_3857)) as g
    from parcelles p
    join parcel_features f on f.idu = p.idu
    join lateral (
      select c.geom_3857 as g from cad_batiments c where c.dep = $1 and st_intersects(c.geom_3857, p.geom_3857)
      union all
      select b.geom_3857 from batiments b where b.dep = $1 and st_intersects(b.geom_3857, p.geom_3857)
    ) b on true
    where p.dep = $1 and f.contenance between ${D.dentCreuse.minContenance} and 20000 and (f.plu_type like 'U%' or f.plu_type like 'AU%')
    group by p.idu`);
  await q(`create index on ${T("bati")} (idu)`);

  // ── Dent creuse ──
  await q(`update parcel_features f set is_dent_creuse = false where f.dep = $1`);
  await q(`drop table if exists ${T("dc")}`);
  await q(`create unlogged table ${T("dc")} as
    with cand as (
      select p.idu, p.geom_3857 as g, cos(radians(st_y(p.pt))) as k
      from parcelles p join parcel_features f using (idu)
      where p.dep = $1 and f.plu_type like 'U%' and f.contenance between ${D.dentCreuse.minContenance} and ${D.dentCreuse.maxContenance}
        and not f.is_copro and ${privateOrNone}
        -- pas de trou : une parcelle qui entoure une maison enclavée est un jardin, pas un terrain à bâtir
        and (select coalesce(sum(st_numinteriorrings(d.geom)), 0) from st_dump(p.geom_3857) d) = 0
        and coalesce((select st_area(t.g) from ${T("bati")} t where t.idu = p.idu), 0) * cos(radians(st_y(p.pt))) ^ 2 < ${D.dentCreuse.maxBatiM2}
        and not exists (select 1 from permis_parcelles pp join permis pe using (num_dau)
                        where pp.idu = p.idu and pe.date_autorisation >= current_date - interval '${D.dentCreuse.permisRecentAns} years')
    ), nb as (
      select c.idu, c.g, c.k, count(n.idu) as n_voisins,
             count(n.idu) filter (where exists (select 1 from cad_batiments b where b.dep = $1 and st_intersects(b.geom_3857, n.geom_3857))) as n_bati,
             st_union(n.geom_3857) as voisins
      from cand c join parcelles n on n.dep = $1 and n.idu <> c.idu and st_dwithin(n.geom_3857, c.g, 1.0 / c.k)
      group by c.idu, c.g, c.k
    )
    select idu, n_voisins, n_bati,
           2 * st_area(g) / nullif(st_perimeter(g), 0) * k as largeur,
           4 * pi() * st_area(g) / nullif(st_perimeter(g) ^ 2, 0) as compacite,
           st_length(st_difference(st_boundary(g), st_buffer(voisins, 1.5 / k))) * k as facade
    from nb`);
  await q(`update parcel_features f set is_dent_creuse = true from ${T("dc")} x
    where x.idu = f.idu and x.largeur >= ${D.dentCreuse.minLargeur} and x.compacite >= ${D.dentCreuse.minCompacite}
      and x.facade >= ${D.dentCreuse.minFacade} and x.n_bati >= ${D.dentCreuse.minVoisinsBatis}
      and x.n_bati::float / nullif(x.n_voisins, 0) >= ${D.dentCreuse.minPartVoisinsBatis}`);

  // ── Divisible ──
  await q(`update parcel_features f set is_divisible = false, lot_libre_m2 = null where f.dep = $1`);
  await q(`drop table if exists ${T("div")}`);
  await q(`create unlogged table ${T("div")} as
    with cand as (
      select p.idu, p.geom_3857 as g, cos(radians(st_y(p.pt))) as k, t.g as bati
      from parcelles p join parcel_features f using (idu) join ${T("bati")} t using (idu)
      where p.dep = $1 and f.usage_principal = 'Résidentiel individuel' and coalesce(f.nb_logements, 1) <= 2
        and (f.plu_type like 'U%' or f.plu_type like 'AU%') and f.contenance >= ${D.divisible.minContenance}
        and not f.is_copro and ${privateOrNone}
    ), free as (
      select c.idu, c.k, c.g,
             (select d.geom from st_dump(st_difference(c.g, st_buffer(c.bati, ${D.divisible.recul}.0 / c.k))) d order by st_area(d.geom) desc limit 1) as lot
      from cand c
    ), front as (
      select f.idu, f.k, f.lot,
             st_difference(st_boundary(f.g), st_buffer((select st_union(n.geom_3857) from parcelles n
               where n.dep = $1 and n.idu <> f.idu and st_dwithin(n.geom_3857, f.g, 1.0 / f.k)), 1.5 / f.k)) as facade_parcelle
      from free f
    )
    select idu,
           st_area(lot) * k ^ 2 as lot_m2,
           2 * st_area(lot) / nullif(st_perimeter(lot), 0) * k as lot_largeur,
           coalesce(st_length(st_intersection(facade_parcelle, st_buffer(lot, 0.5 / k))) * k, 0) as lot_facade
    from front where lot is not null`);
  await q(`update parcel_features f set is_divisible = true, lot_libre_m2 = round(x.lot_m2::numeric) from ${T("div")} x
    where x.idu = f.idu and x.lot_m2 >= ${D.divisible.minLot} and x.lot_largeur >= ${D.divisible.minLargeurLot} and x.lot_facade >= ${D.divisible.minFacadeLot}`);

  // ── Monopropriété : un seul propriétaire, une société privée, pour tout l'immeuble ──
  await q(`update parcel_features f set is_monopropriete = coalesce(
      f.usage_principal = 'Résidentiel collectif' and coalesce(f.nb_logements, 0) >= ${D.monopropriete.minLogements} and not f.is_copro
      and f.is_pm and f.pm_count = 1 and f.pm_groupe = 'personnes morales non remarquables'
      -- aucun local de l'immeuble n'appartient à une autre société
      and not exists (select 1 from pm_locaux l where l.idu = f.idu and l.siren <> f.pm_siren and l.droit in ('P', 'N')), false)
    where f.dep = $1`);

  for (const t of ["bati", "dc", "div"]) await q(`drop table if exists ${T(t)}`);
}

/**
 * Contexte communal pour le score : cycle de revente, rotation, prix médian, vacance.
 * Le cycle de revente se mesure sur les MAISONS : sur un immeuble, chaque vente de lot compterait comme une revente de la parcelle.
 */
async function communeStats(q: (text: string) => Promise<unknown>) {
  await q(`delete from commune_stats where dep = $1`);
  await q(`
    with anchor as (
      select max(date_mutation) as d from dvf_mutations where dep = $1
    ), houses as (
      -- Maisons : taux annuel de revente (ventes des 12 derniers mois couverts par le DVF / parc de maisons).
      -- Un cycle mesuré sur les intervalles entre deux ventes serait biaisé (fenêtre DVF de 5 ans seulement) ;
      -- on estime donc la durée moyenne de détention par 1 / taux annuel, bornée à 6–20 ans.
      select f.insee,
             count(*) as n,
             100.0 * count(*) filter (where f.last_sale_date > (select d from anchor) - interval '12 months') / count(*) as rate
      from parcel_features f where f.dep = $1 and f.usage_principal = 'Résidentiel individuel' group by f.insee
    ), turn as (
      select f.insee, 100.0 * count(*) filter (where f.last_sale_date > (select d from anchor) - interval '12 months') / coalesce(nullif(count(f.usage_principal), 0), nullif(count(*) filter (where f.nb_batiments > 0), 0)) as t
      from parcel_features f where f.dep = $1 group by f.insee
    ), px as (
      select insee, percentile_cont(0.5) within group (order by prix_m2) as p from dvf_mutations
      where dep = $1 and prix_m2 is not null and type_principal in ('Maison', 'Appartement') and date_mutation > (select d from anchor) - interval '24 months' group by insee
    )
    insert into commune_stats (insee, dep, cycle_years, turnover_pct, prix_m2_median, vacance_pct)
    select t.insee, $1, case when h.n >= 50 and h.rate > 0 then least(20, greatest(6, 100 / h.rate)) else 12 end, t.t, px.p, v.taux_vacance
    from turn t left join houses h using (insee) left join px using (insee) left join vacance_communes v on v.insee = t.insee`);
}
