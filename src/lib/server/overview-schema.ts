/**
 * Fichier « vue large » d'un département (overview-<dep>.db.br) : de quoi dessiner la carte dézoomée (mosaïque, zones PLU, regroupements)
 * et compter les biens sans télécharger les morceaux détaillés. Aucune géométrie de parcelle, seulement leur position.
 *  - clé `k` = tuile z12 (tx·4096 + ty) · 2^20 + rang : lire une zone = lire quelques plages de clés, sans index supplémentaire
 *  - `px`, `py` = position dans la tuile z12 (0–4095, ≈ 1,7 m)
 *  - la vue `parcelles` reprend les noms de colonnes de la table détaillée : les filtres (buildWhere) s'appliquent tels quels
 */
export const OV_SEQ = 2 ** 20;
export const OV_EXTENT = 4096;
export const ovKey = (tx: number, ty: number) => (tx * 4096 + ty) * OV_SEQ;

export const OV_USAGES = ["Résidentiel individuel", "Résidentiel collectif", "Tertiaire", "Secondaire", "Primaire", "Dépendance"];

export const OVERVIEW_TABLES = `
create table p (
  k integer primary key, px integer, py integer, contenance integer, emprise integer, libre integer, u integer, annee integer, nbl integer,
  prix integer, pm2 integer, vente text, dpe text, plu text, is_pm integer, pm integer, is_copro integer, score integer,
  is_passoire integer, is_divisible integer, is_monopropriete integer, is_dent_creuse integer
);
create table pmd (id integer primary key, denom text, forme text, groupe text);
create view parcelles as select p.k, p.px, p.py, p.contenance, p.emprise as emprise_bati, p.libre as surface_libre,
  case p.u ${OV_USAGES.map((l, i) => `when ${i + 1} then '${l}'`).join(" ")} end as usage_principal,
  p.annee as annee_construction, p.nbl as nb_logements, p.prix as last_sale_price, p.pm2 as last_sale_prix_m2, p.vente as last_sale_date,
  round((julianday('now') - julianday(p.vente)) / 365.25, 1) as hold_years, p.dpe as dpe_latest, p.plu as plu_type, p.is_pm,
  d.denom as pm_denomination, d.forme as pm_forme, d.groupe as pm_groupe, p.is_copro, p.score, p.is_passoire, p.is_divisible, p.is_monopropriete, p.is_dent_creuse
  from p left join pmd d on d.id = p.pm;
create table ventes (k integer primary key, px integer, py integer, pk integer, d text);
create table permis (k integer primary key, px integer, py integer, pk integer, d text);
create table copros (k integer primary key, px integer, py integer, pk integer);
create table plu_zones (gid text primary key, typezone text, libelle text, libelong text, geom blob not null);
create table idx_plu_zones (z integer not null, tx integer not null, ty integer not null, id text not null, primary key (z, tx, ty, id)) without rowid;
`;

/** Terrains nus (ni bâtiment, ni vente, ni DPE, ni personne morale) : fichier séparé, lu seulement quand un filtre peut les concerner. */
export const LAND_TABLES = `
create table t (k integer primary key, px integer, py integer, contenance integer, libre integer, plu text);
create view parcelles as select t.k, t.px, t.py, t.contenance, 0 as emprise_bati, coalesce(t.libre, t.contenance) as surface_libre,
  null as usage_principal, null as annee_construction, null as nb_logements, null as last_sale_price, null as last_sale_prix_m2, null as last_sale_date,
  null as hold_years, null as dpe_latest, t.plu as plu_type, 0 as is_pm, null as pm_denomination, null as pm_forme, null as pm_groupe, 0 as is_copro,
  null as score, 0 as is_passoire, 0 as is_divisible, 0 as is_monopropriete, 0 as is_dent_creuse from t;
`;
