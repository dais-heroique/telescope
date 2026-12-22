import { droitLabel, droitRank, isSiren, roleOf } from "@/lib/parcelle/droits";
import type { OwnerEntity, OwnerReport, ParcelBase } from "@/lib/parcelle/types";
import { fmtDate } from "@/lib/parcelle/format";
import { cached, fetchJson, soft } from "../cache";
import { query } from "../db";
import { getCompany } from "../entreprises";

const PUBLIC_RE = /^(commune|département|région|état|etat|établissements publics|office hlm|groupement)/i;
type PmRow = { siren: string; denomination: string | null; forme_juridique: string | null; groupe_personne: string | null; millesime: number | null; droit?: string | null; nb?: number | null };

async function enrich(e: OwnerEntity): Promise<OwnerEntity> {
  if (!isSiren(e.siren)) return e;
  const [c, bod] = await Promise.all([
    getCompany(e.siren),
    soft(
      cached(`bodacc:${e.siren}`, 86400, async () => {
        const spaced = `${e.siren.slice(0, 3)} ${e.siren.slice(3, 6)} ${e.siren.slice(6, 9)}`;
        const q = new URLSearchParams({ where: `registre="${spaced}"`, limit: "10", order_by: "dateparution desc", select: "dateparution,typeavis_lib,familleavis_lib" });
        return fetchJson<{ results: { dateparution: string; typeavis_lib: string; familleavis_lib: string }[] }>(`https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records?${q}`);
      }),
    ),
  ]);
  return {
    ...e,
    etat: c ? (c.actif ? "Active" : "Cessée") : null,
    creation: c?.creation ?? null,
    fermeture: c?.fermeture ?? null,
    siege: c?.siege ?? null,
    naf: c?.naf ?? null,
    dirigeants: c?.dirigeants ?? [],
    annonces: (bod?.results ?? []).map((a) => ({ date: a.dateparution, type: a.typeavis_lib, famille: a.familleavis_lib })),
  };
}

const toEntity = (r: PmRow, scope: OwnerEntity["scope"]): OwnerEntity => ({
  siren: r.siren, denomination: r.denomination, forme: r.forme_juridique, groupe: r.groupe_personne, role: roleOf(r.droit), droit: droitLabel(r.droit), scope, locaux: r.nb ?? null,
});

/**
 * Qui possède, qui exploite, qui gère : le fichier DGFiP inscrit les trois au même endroit, distingués par le « code droit ».
 * Les personnes physiques n'y figurent pas : leur absence signifie « propriétaire privé », jamais un nom.
 */
export async function getProprietaire(base: ParcelBase): Promise<OwnerReport> {
  const address = base.address ?? `${base.section} ${base.numero}, ${base.commune ?? base.insee}`;
  const anonymous = { destinataire: "Au propriétaire", adresse: address };
  if (base.mode !== "imported") {
    return {
      type: "inconnu", entities: [], copro: null, publicOwner: false, asOf: null, warning: null, courrier: anonymous,
      note: "Les données de propriété ne sont pas disponibles pour cette parcelle. Un courrier « Au propriétaire » reste possible.",
    };
  }
  // `select *` : la colonne « droit » manque dans les données construites avant son ajout
  const [pm, locaux, copro, sale] = await Promise.all([
    query<PmRow>("select * from pm_parcelles where idu = ? limit 40", [base.idu]),
    query<PmRow>("select * from pm_locaux where idu = ? order by nb desc limit 60", [base.idu]).catch(() => [] as PmRow[]),
    query<{ numero: string; nom: string | null; nb_lots: number | null }>("select c.numero, c.nom, c.nb_lots from rnic_parcelles rp join rnic_copros c using (numero) where rp.idu = ? limit 1", [base.idu]),
    query<{ d: string | null }>("select last_sale_date as d from parcelles where idu = ?", [base.idu]),
  ]);
  const priv = (r: PmRow) => (r.groupe_personne === "personnes morales non remarquables" ? 0 : 1);
  pm.sort((a, b) => droitRank(a.droit) - droitRank(b.droit) || priv(a) - priv(b));
  const ground = pm.map((r) => toEntity(r, "parcelle"));
  // Sociétés inscrites seulement pour des locaux de l'immeuble (lots, boutiques, bureaux)
  const known = new Set(pm.map((r) => `${r.siren}|${roleOf(r.droit)}`));
  const units = locaux.filter((r) => !known.has(`${r.siren}|${roleOf(r.droit)}`)).map((r) => toEntity(r, "locaux"));
  const all = [...ground.slice(0, 12), ...units.slice(0, 20)];
  const top = new Set(all.filter((e) => e.scope === "parcelle").slice(0, 4).concat(all.filter((e) => e.scope === "locaux").slice(0, 2)));
  const entities = await Promise.all(all.map((e) => (top.has(e) ? enrich(e) : e)));

  const owners = entities.filter((e) => e.scope === "parcelle" && e.role === "proprietaire");
  const stateManaged = pm.some((r) => r.droit === "Z");
  const main = owners[0];
  const millesime = pm[0]?.millesime ?? locaux[0]?.millesime ?? null;
  const type: OwnerReport["type"] = main ? "personne_morale" : stateManaged ? "etat" : copro[0] ? "copropriete" : ground.length ? "inconnu" : "particulier";
  const note = {
    personne_morale: "Propriétaire inscrit au cadastre (fichier officiel DGFiP des personnes morales).",
    etat: "Bien de l'État, confié à un gestionnaire.",
    copropriete: "Immeuble en copropriété : chaque logement ou local a son propre propriétaire. Les noms des particuliers ne sont pas publics.",
    inconnu: "Le cadastre indique un gestionnaire ou un exploitant pour ce bien, mais pas le nom du propriétaire.",
    particulier: "Aucune société ni organisme public inscrit comme propriétaire : le bien appartient très probablement à un ou des particuliers, dont le nom n'est pas public (RGPD).",
  }[type];
  const sold = sale[0]?.d ?? null;
  return {
    type,
    entities,
    copro: copro[0] ? { numero: copro[0].numero, nom: copro[0].nom, lots: copro[0].nb_lots } : null,
    publicOwner: stateManaged || Boolean(main?.groupe && PUBLIC_RE.test(main.groupe)),
    asOf: millesime ? `1er janvier ${millesime}` : null,
    warning: millesime && sold && sold >= `${millesime}-01-01` ? `Une vente a été enregistrée le ${fmtDate(sold)}, après la date de ce fichier : le propriétaire a pu changer.` : null,
    courrier: main ? { destinataire: `À l'attention du représentant légal de ${main.denomination ?? main.siren}`, adresse: main.siege ?? address } : anonymous,
    note,
  };
}
