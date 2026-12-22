import { isSiren } from "@/lib/parcelle/droits";
import { cached, fetchJson, soft } from "./cache";

/**
 * Entreprises et établissements (SIRENE) : API officielle « Recherche d'entreprises » (données du jour), et en cas de panne la copie
 * mensuelle publiée par Opendatasoft. Les deux sont gratuites et sans clé.
 */
const API = "https://recherche-entreprises.api.gouv.fr";
const ODS = "https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/economicref-france-sirene-v3/records";

export interface Company { siren: string; actif: boolean; creation: string | null; fermeture: string | null; siege: string | null; naf: string | null; dirigeants: { qualite: string | null; nom: string }[] }
export interface Establishment { siren: string; siret: string; name: string; individual: boolean; adresse: string | null; naf: string | null; effectif: string | null; since: string | null; isSiege: boolean; lon: number | null; lat: number | null }

interface ApiCompany {
  results: {
    siren: string; nom_complet: string; nature_juridique: string | null; etat_administratif: string; date_creation: string | null; date_fermeture: string | null;
    siege: { siret: string; adresse: string | null; activite_principale: string | null };
    dirigeants?: { nom?: string; prenoms?: string; denomination?: string; qualite?: string }[];
    matching_etablissements?: { siret: string; adresse: string | null; activite_principale: string | null; etat_administratif: string; date_creation: string | null; tranche_effectif_salarie: string | null; nom_commercial?: string | null; liste_enseignes?: string[] | null; latitude?: string | null; longitude?: string | null }[];
  }[];
}
type Ods = { results: Record<string, string | null | { lon: number; lat: number }>[] };
const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const n = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

const ods = (where: string, select: string, limit: number) =>
  fetchJson<Ods>(`${ODS}?${new URLSearchParams({ where, select, limit: String(limit) })}`, { timeoutMs: 10_000 });

/** Fiche d'une société par SIREN, ou `null` si les deux sources sont muettes. */
export async function getCompany(siren: string): Promise<Company | null> {
  if (!isSiren(siren)) return null;
  return soft(
    cached(`entreprise:${siren}`, 86400, async () => {
      const j = await soft(fetchJson<ApiCompany>(`${API}/search?q=${siren}&per_page=1`, { timeoutMs: 5000 }));
      const r = j?.results.find((x) => x.siren === siren);
      if (r) {
        return {
          siren, actif: r.etat_administratif !== "C", creation: r.date_creation, fermeture: r.date_fermeture, siege: r.siege?.adresse ?? null, naf: r.siege?.activite_principale ?? null,
          // Dirigeants : informations légales publiques (RNE), affichées à la demande, jamais stockées ni exportées.
          dirigeants: (r.dirigeants ?? []).slice(0, 6).map((d) => ({ qualite: d.qualite ?? null, nom: d.denomination ?? `${d.prenoms ?? ""} ${d.nom ?? ""}`.trim() })),
        };
      }
      const o = (await ods(`siren='${siren}' and etablissementsiege='oui'`, "etatadministratifunitelegale,datecreationunitelegale,adresseetablissement,codepostaletablissement,libellecommuneetablissement,activiteprincipaleunitelegale", 1)).results[0];
      if (!o) throw new Error("société introuvable");
      return {
        siren, actif: !/cess/i.test(s(o.etatadministratifunitelegale) ?? ""), creation: s(o.datecreationunitelegale), fermeture: null,
        siege: [s(o.adresseetablissement), s(o.codepostaletablissement), s(o.libellecommuneetablissement)].filter(Boolean).join(" ") || null,
        naf: s(o.activiteprincipaleunitelegale), dirigeants: [],
      };
    }),
  );
}

/** Établissements actifs autour d'un point. `null` = aucune source n'a répondu (à ne pas confondre avec « aucun établissement »). */
export async function establishmentsNear(lon: number, lat: number, radiusM: number): Promise<{ items: Establishment[]; source: string } | null> {
  return soft(
    cached(`sirene:near:${lon.toFixed(5)},${lat.toFixed(5)}:${radiusM}`, 86400, async () => {
      const j = await soft(fetchJson<ApiCompany>(`${API}/near_point?lat=${lat}&long=${lon}&radius=${radiusM / 1000}&per_page=25&limite_matching_etablissements=20&etat_administratif=A`, { timeoutMs: 6000 }));
      if (j?.results) {
        const items = j.results.flatMap((r) =>
          (r.matching_etablissements ?? []).filter((e) => e.etat_administratif === "A").map((e): Establishment => {
            const individual = r.nature_juridique === "1000";
            const brand = e.nom_commercial || e.liste_enseignes?.[0] || null;
            return { siren: r.siren, siret: e.siret, individual, name: brand ?? (individual ? "Entrepreneur individuel" : r.nom_complet), adresse: e.adresse, naf: e.activite_principale, effectif: e.tranche_effectif_salarie, since: e.date_creation, isSiege: e.siret === r.siege?.siret, lon: n(e.longitude), lat: n(e.latitude) };
          }),
        );
        return { items, source: "SIRENE (Insee), données du jour" };
      }
      const o = await ods(
        `within_distance(geolocetablissement, geom'POINT(${lon} ${lat})', ${Math.round(radiusM)}m) and etatadministratifetablissement='Actif'`,
        "siren,siret,denominationunitelegale,enseigne1etablissement,denominationusuelleetablissement,categoriejuridiqueunitelegale,adresseetablissement,activiteprincipaleetablissement,trancheeffectifsetablissement,datecreationetablissement,etablissementsiege,geolocetablissement",
        100,
      );
      const items = o.results.map((r): Establishment => {
        const individual = s(r.categoriejuridiqueunitelegale) === "1000";
        const g = r.geolocetablissement as { lon: number; lat: number } | null;
        const brand = s(r.enseigne1etablissement) ?? s(r.denominationusuelleetablissement);
        return { siren: String(r.siren), siret: String(r.siret), individual, name: brand ?? (individual ? "Entrepreneur individuel" : (s(r.denominationunitelegale) ?? "Établissement")), adresse: s(r.adresseetablissement), naf: s(r.activiteprincipaleetablissement), effectif: s(r.trancheeffectifsetablissement), since: s(r.datecreationetablissement), isSiege: s(r.etablissementsiege) === "oui", lon: g?.lon ?? null, lat: g?.lat ?? null };
      });
      return { items, source: "SIRENE (Insee), copie du mois" };
    }),
  );
}
