import type { ParcelBase, RiskItem, RiskReport } from "@/lib/parcelle/types";
import { cached, fetchJson, soft } from "../cache";

const G = "https://georisques.gouv.fr/api/v1";
type Paged<T> = { data: T[] };

export async function getRisques(base: ParcelBase): Promise<RiskReport> {
  const [lon, lat] = base.centroid;
  const ll = `${lon},${lat}`;
  const insee = base.insee;
  // Chaque réponse est gardée à part, et seulement si elle est bonne : une panne passagère ne doit pas passer pour « aucun risque » pendant un mois
  const manque: string[] = [];
  const lire = async <T,>(nom: string, chemin: string): Promise<T | null> => {
    const r = await soft(cached(`georisques3:${chemin}`, 30 * 86400, () => fetchJson<T>(`${G}/${chemin}`)));
    if (!r) manque.push(nom);
    return r;
  };
  const [gaspar, rga, radon, seisme, azi, mvt, icpe] = await Promise.all([
    lire<Paged<{ risques_detail: { libelle_risque_long: string }[] }>>("risques de la commune", `gaspar/risques?code_insee=${insee}`),
    lire<{ exposition?: string; codeExposition?: string }>("argiles", `rga?latlon=${ll}`),
    lire<Paged<{ classe_potentiel: string }>>("radon", `radon?code_insee=${insee}`),
    lire<Paged<{ zone_sismicite: string }>>("sismicité", `zonage_sismique?code_insee=${insee}`),
    lire<Paged<{ libelle_azi: string }>>("zones inondables", `gaspar/azi?code_insee=${insee}`),
    lire<Paged<{ type: string; fiabilite?: string; date_debut?: string }>>("mouvements de terrain", `mvt?latlon=${ll}&rayon=500`),
    lire<Paged<{ raisonSociale: string; regime?: string; distance?: number }>>("installations classées", `installations_classees?latlon=${ll}&rayon=1000&page_size=20`),
  ]);
  const items: RiskItem[] = [];
  // Géorisques répond ici pour la commune entière, même quand on lui donne un point : rien ne dit que la parcelle est inondable
  if (azi?.data?.length) items.push({ label: "Atlas des zones inondables (commune)", level: "Parcelle à situer sur la carte", detail: azi.data.map((a) => a.libelle_azi).join(" ; ") });
  if (rga?.exposition) items.push({ label: "Retrait-gonflement des argiles", level: rga.exposition });
  if (seisme?.data?.[0]) items.push({ label: "Sismicité", level: seisme.data[0].zone_sismicite });
  if (radon?.data?.length) items.push({ label: "Potentiel radon (commune)", level: `Classe ${Math.max(...radon.data.map((r) => Number(r.classe_potentiel)))}` });
  if (mvt?.data?.length) items.push({ label: "Mouvements de terrain (500 m)", level: `${mvt.data.length} événement${mvt.data.length > 1 ? "s" : ""}`, detail: [...new Set(mvt.data.map((m) => m.type))].join(", ") });
  const communeRisks = [...new Set((gaspar?.data ?? []).flatMap((g) => g.risques_detail.map((r) => r.libelle_risque_long)))];
  if (communeRisks.length) items.push({ label: "Risques recensés sur la commune", detail: communeRisks.join(" ; ") });
  return { items, icpe: (icpe?.data ?? []).map((i) => ({ nom: i.raisonSociale, distance: i.distance ?? null, regime: i.regime ?? null })), manque, source: "Géorisques" };
}
