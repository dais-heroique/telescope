"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Check, FileDown, HelpCircle, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { planMasse, volumes } from "@/lib/faisabilite/dessin";
import { AVERTISSEMENT, AVIS, euros, lignes, m2, niveaux, origineRegle, REFERENCES, source, valeurRegle, zonesTexte } from "@/lib/faisabilite/textes";
import { MESURES, PROGRAMMES, type Donnees, type Faisabilite, type Mesure, type Resultat, type Scenario } from "@/lib/faisabilite/types";
import { DessinSvg } from "./DessinSvg";

const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="titre text-2xl font-bold">{children}</h2>;

function Projet({ s, d, demolir }: { s: Scenario; d: Donnees; demolir: boolean }) {
  const plan = useMemo(() => planMasse(d.terrain, s, demolir), [d, s, demolir]);
  const vue = useMemo(() => volumes(d.terrain, s, demolir), [d, s, demolir]);
  return (
    <div className="mt-5 grid gap-6 lg:grid-cols-2">
      <figure><DessinSvg d={plan} titre={`Plan de masse : ${s.nom}`} className="max-h-[30rem]" /><figcaption className="mt-2 text-sm text-muted-foreground">Plan de masse. En rouge, le côté rue ; en vert, le projet{s.parkings.length ? " ; P, le parking" : ""}.</figcaption></figure>
      <figure><DessinSvg d={vue} titre={`Volumes : ${s.nom}`} className="max-h-[30rem]" /><figcaption className="mt-2 text-sm text-muted-foreground">Volumes du projet parmi les bâtiments voisins.</figcaption></figure>
      <div>
        <p className="max-w-[60ch] leading-relaxed">{s.idee}</p>
        {s.alertes.map((a) => <p key={a} className="mt-3 flex gap-2 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />{a}</p>)}
        <div className="mt-5 grid gap-5 text-sm sm:grid-cols-2">
          <div><h4 className="font-semibold">Atouts</h4><ul className="mt-1 list-disc space-y-1 pl-4">{s.atouts.map((x) => <li key={x}>{x}</li>)}</ul></div>
          <div><h4 className="font-semibold">Limites</h4><ul className="mt-1 list-disc space-y-1 pl-4">{s.limites.map((x) => <li key={x}>{x}</li>)}</ul></div>
        </div>
      </div>
      <dl className="h-fit divide-y rounded-lg border bg-card text-sm">
        {lignes(s).map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium tabular-nums">{v}</dd></div>)}
      </dl>
    </div>
  );
}

function Resultats({ e, r, d }: { e: Faisabilite; r: Resultat; d: Donnees }) {
  const [i, setI] = useState(0);
  const s = r.scenarios[i];
  return (
    <div className="space-y-12">
      <section>
        <p className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${r.constructible === "oui" ? "bg-beacon text-beacon-foreground" : r.constructible === "non" ? "bg-destructive text-white" : "bg-vif text-vif-foreground"}`}>{AVIS[r.constructible]}</p>
        <p className="mt-4 max-w-[70ch] text-lg leading-relaxed">{r.avis}</p>
      </section>

      {!d.reglement && <p className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm">Le règlement d&apos;urbanisme n&apos;a pas pu être lu automatiquement pour cette commune. Les chiffres ci-dessous reposent sur des hypothèses prudentes. Téléchargez le règlement sur le site de la mairie, puis <Link href={`/faisabilite?p=${d.terrain.parcelles.map((p) => p.idu).join(",")}`} className="font-medium underline underline-offset-4">relancez l&apos;étude en l&apos;ajoutant</Link>.</p>}

      {s ? (
        <section>
          <H2>{r.scenarios.length > 1 ? `${r.scenarios.length} projets possibles` : "Un projet possible"}</H2>
          <div role="tablist" aria-label="Projets" className="mt-4 grid gap-3 sm:grid-cols-3">
            {r.scenarios.map((x, k) => (
              <button key={k} type="button" role="tab" aria-selected={k === i} onClick={() => setI(k)} className={`rounded-lg border bg-card p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${k === i ? "border-beacon ring-1 ring-beacon" : "hover:bg-accent"}`}>
                <span className="block font-semibold">{x.nom}</span>
                <span className="titre mt-2 block text-2xl font-bold tabular-nums">{!x.batiments.length ? "Ne tient pas" : x.logements ? `${x.logements} ${x.type === "maisons" ? "maison" : "logement"}${x.logements > 1 ? "s" : ""}` : m2(x.sdp)}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{x.batiments.length ? `${niveaux(x.niveaux)}, ${m2(x.sdp)} de plancher` : "Les reculs laissent trop peu de place"}</span>
              </button>
            ))}
          </div>
          <Projet s={s} d={d} demolir={e.demolir} />
        </section>
      ) : <p>Aucun projet n&apos;est proposé sur ce terrain.</p>}

      <section>
        <H2>Les règles utilisées pour le calcul</H2>
        <dl className="mt-4 grid gap-x-8 sm:grid-cols-2">
          {(Object.keys(MESURES) as Mesure[]).map((m) => (
            <div key={m} className="flex items-baseline justify-between gap-4 border-b py-2.5 text-sm"><dt>{MESURES[m].nom}<span className="block text-xs text-muted-foreground">{origineRegle(r, m)}</span></dt><dd className="shrink-0 text-right font-semibold tabular-nums">{valeurRegle(r.retenues, m)}</dd></div>
          ))}
        </dl>
      </section>

      {r.regles.length > 0 && (
        <section>
          <H2>Ce que dit le règlement</H2>
          <p className="mt-2 max-w-[70ch] text-sm text-muted-foreground">{d.reglement && <>Source : {d.reglement.url ? <a href={d.reglement.url} target="_blank" rel="noreferrer" className="font-medium text-foreground underline underline-offset-4">{d.reglement.nom}</a> : d.reglement.nom}, {d.reglement.lues === d.reglement.pages ? `${d.reglement.pages} pages lues` : `${d.reglement.lues} pages utiles lues sur ${d.reglement.pages}`}. </>}Chaque citation est recherchée dans le PDF ; celles qu&apos;on ne retrouve pas sont signalées.</p>
          <ul className="mt-4 divide-y rounded-lg border bg-card">
            {r.regles.map((x, k) => (
              <li key={k} className="grid gap-x-6 gap-y-1 px-4 py-3 text-sm sm:grid-cols-[11rem_minmax(0,1fr)_9rem]">
                <h3 className="font-semibold">{x.theme}</h3>
                <div><p>{x.regle}</p>{x.citation && <p className="mt-1 text-muted-foreground">« {x.citation} »</p>}</div>
                <p className="sm:text-right">{d.reglement?.url && x.page ? <a href={`${d.reglement.url}#page=${x.page}`} target="_blank" rel="noreferrer" className="underline underline-offset-4">{source(x)}</a> : source(x)}
                  <span className={`mt-1 flex items-center gap-1 text-xs sm:justify-end ${x.verifiee ? "text-beacon" : "text-destructive"}`}>{x.verifiee ? <><Check className="size-3.5" /> Citation retrouvée</> : <><HelpCircle className="size-3.5" /> À vérifier</>}</span></p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.contraintes.length > 0 && (
        <section>
          <H2>Les contraintes du terrain</H2>
          <ul className="mt-4 divide-y rounded-lg border bg-card">
            {[...r.contraintes].sort((a, b) => ["forte", "moyenne", "faible"].indexOf(a.importance) - ["forte", "moyenne", "faible"].indexOf(b.importance)).map((c, k) => (
              <li key={k} className="grid gap-x-6 gap-y-1 px-4 py-3 text-sm sm:grid-cols-[11rem_minmax(0,1fr)_9rem]"><h3 className="font-semibold">{c.sujet}</h3><p>{c.effet}</p><p className={`sm:text-right ${c.importance === "forte" ? "font-semibold text-destructive" : "text-muted-foreground"}`}>Importance {c.importance}</p></li>
            ))}
          </ul>
        </section>
      )}

      {r.a_verifier.length > 0 && (
        <section>
          <H2>À vérifier avant d&apos;aller plus loin</H2>
          <ul className="mt-4 max-w-[75ch] space-y-3 text-sm">{r.a_verifier.map((v, k) => <li key={k}><p>{v.point}</p><p className="text-muted-foreground">Auprès de : {v.aupres_de}</p></li>)}</ul>
        </section>
      )}

      {(d.prix.length > 0 || d.permis.length > 0) && (
        <section>
          <H2>Le marché autour</H2>
          <ul className="mt-4 space-y-1.5 text-sm">
            {d.prix.map((p) => <li key={p.type}><strong>{p.type} :</strong> {p.median.toLocaleString("fr-FR")} € le m², prix médian de {p.n} ventes à moins de 1 km.</li>)}
            {d.permis.length > 0 && <li>{d.permis.length} autorisation{d.permis.length > 1 ? "s" : ""} d&apos;urbanisme à proximité.</li>}
          </ul>
          {r.scenarios.some((x) => x.valeurVente) && <p className="mt-2 max-w-[70ch] text-sm text-muted-foreground">La valeur indiquée pour chaque projet ({r.scenarios.filter((x) => x.valeurVente).map((x) => euros(x.valeurVente!)).join(", ")}) multiplie la surface habitable par ce prix. Le neuf se vend souvent plus cher ; terrain, travaux et frais ne sont pas déduits.</p>}
        </section>
      )}
      <p className="max-w-[80ch] border-t pt-5 text-sm leading-relaxed text-muted-foreground">{AVERTISSEMENT} {REFERENCES}</p>
    </div>
  );
}

export function Rapport({ id }: { id: string }) {
  const router = useRouter();
  const [pdf, setPdf] = useState<"" | "en_cours" | "echec">("");
  const [confirme, setConfirme] = useState(false);
  const q = useQuery({
    queryKey: ["faisabilite", id],
    queryFn: async () => {
      const r = await fetch(`/api/faisabilite/${id}`);
      if (!r.ok) throw new Error(r.status === 404 ? "Cette étude n'existe pas ou a été supprimée." : "L'étude n'a pas pu être chargée.");
      return (await r.json()) as Faisabilite;
    },
    refetchInterval: (x) => (x.state.data?.statut === "en_cours" ? 4000 : false),
    retry: 1,
  });
  const e = q.data;
  async function telecharger() {
    setPdf("en_cours");
    const r = await fetch(`/api/faisabilite/${id}/pdf`).catch(() => null);
    if (!r?.ok) return setPdf("echec");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await r.blob());
    a.download = `faisabilite-${e?.titre.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60)}.pdf`;
    a.click();
    setPdf("");
  }
  async function supprimer() {
    if (!confirme) return setConfirme(true);
    const r = await fetch(`/api/faisabilite/${id}`, { method: "DELETE" });
    if (r.ok) router.push("/faisabilite");
  }
  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-6">
      <Link href="/faisabilite" className="text-sm text-muted-foreground hover:underline">← Études de faisabilité</Link>
      {q.isLoading && <Loader2 className="mt-10 size-5 animate-spin" aria-label="Chargement" />}
      {q.error && !e && <p className="mt-6 text-destructive">{(q.error as Error).message}</p>}
      {e && (
        <>
          <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="titre text-4xl font-bold">{e.titre}</h1>
              <p className="mt-2 text-muted-foreground">{PROGRAMMES[e.programme]}{e.donnees ? `, terrain de ${m2(e.donnees.terrain.surface)}, zone ${zonesTexte(e.donnees)}` : ""}</p>
            </div>
            {e.statut !== "en_cours" && (
              <div className="flex gap-2">
                {e.statut === "termine" && <Button onClick={telecharger} disabled={pdf === "en_cours"}>{pdf === "en_cours" ? <Loader2 className="animate-spin" /> : <FileDown />} Télécharger le PDF</Button>}
                <Button variant="outline" onClick={supprimer} onBlur={() => setConfirme(false)}><Trash2 /> {confirme ? "Confirmer" : "Supprimer"}</Button>
              </div>
            )}
          </div>
          {pdf === "echec" && <p role="alert" className="mt-3 text-sm text-destructive">Le PDF n&apos;a pas pu être préparé. Réessayez.</p>}
          <div className="mt-8">
            {e.statut === "en_cours" && <div role="status" className="rounded-lg border bg-card p-6"><p className="flex items-center gap-3 font-medium"><Loader2 className="size-5 animate-spin text-beacon" /> {e.etape ?? "Préparation"}…</p><p className="mt-2 text-sm text-muted-foreground">Comptez une à quatre minutes. Vous pouvez quitter cette page : l&apos;étude vous attendra dans votre liste.</p></div>}
            {e.statut === "erreur" && <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-6"><p role="alert">{e.erreur}</p><Button asChild className="mt-4"><Link href="/faisabilite">Refaire une étude</Link></Button></div>}
            {e.statut === "termine" && e.resultat && e.donnees && <Resultats e={e} r={e.resultat} d={e.donnees} />}
          </div>
        </>
      )}
    </main>
  );
}
