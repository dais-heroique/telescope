"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Lock, X } from "lucide-react";
import { FormError, useSubmit } from "@/components/auth/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CHANGEMENT_JOURS, offre, type Plan } from "@/config/offres";
import { DEPARTEMENTS, nomDep } from "@/lib/geo/departements";
import type { Choix } from "@/lib/server/zones";

const simple = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[-']/g, " ");
const jour = (s: number) => new Date(s * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" });

/** France métropolitaine en projection simple ; l'outre-mer se choisit dans la liste. */
const VUE = { w: 560, h: 548 };
const px = (lon: number) => ((lon + 5.3) / 15) * VUE.w;
const py = (lat: number) => ((51.2 - lat) / 10) * VUE.h;
type Contours = GeoJSON.FeatureCollection<GeoJSON.MultiPolygon, { code: string }>;

function useContours() {
  const [formes, setFormes] = useState<{ code: string; d: string }[]>([]);
  useEffect(() => {
    void fetch("/departements.geojson").then((r) => r.json() as Promise<Contours>).then((fc) => setFormes(
      fc.features.filter((f) => f.properties.code.length === 2).map((f) => ({
        code: f.properties.code,
        d: f.geometry.coordinates.map((p) => `M${p[0]!.map((c) => `${px(c[0]!).toFixed(1)} ${py(c[1]!).toFixed(1)}`).join("L")}Z`).join(""),
      })),
    )).catch(() => undefined); // la liste suffit
  }, []);
  return formes;
}

export function ChoixDepartements({ plan, choix }: { plan: Plan; choix: Choix }) {
  const { max } = choix;
  const premier = choix.choisis.length === 0;
  const trop = choix.choisis.length > max; // offre réduite : il faut en garder moins
  const [deps, setDeps] = useState<string[]>(trop ? [] : choix.choisis.map((c) => c.dep));
  const [q, setQ] = useState("");
  const [fait, setFait] = useState(false);
  const { busy, submit, error } = useSubmit();
  const formes = useContours();
  const bloque = (d: string) => (trop ? null : choix.choisis.find((c) => c.dep === d)?.libreLe) ?? null;
  const plein = deps.length >= max;

  function basculer(d: string) {
    setFait(false);
    if (deps.includes(d)) { if (!bloque(d)) setDeps(deps.filter((x) => x !== d)); }
    else if (max === 1 && !(deps[0] && bloque(deps[0]))) setDeps([d]);
    else if (!plein) setDeps([...deps, d]);
  }
  async function valider() {
    if (!(await submit("/api/departements", { deps })).ok) return;
    if (premier) window.location.href = "/carte";
    else setFait(true);
  }
  const change = [...deps].sort().join() !== choix.choisis.map((c) => c.dep).sort().join();
  const liste = DEPARTEMENTS.filter((d) => !q.trim() || simple(d.nom).includes(simple(q.trim())) || d.code.toLowerCase().startsWith(q.trim().toLowerCase()));

  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-4">
      {!premier && <Link href="/carte" className="text-sm text-muted-foreground hover:underline">← Carte</Link>}
      <h1 className="titre mt-2 text-4xl font-bold">{max === 1 ? "Choisissez votre département" : `Choisissez vos ${max} départements`}</h1>
      <p className="mt-3 max-w-[62ch] leading-relaxed text-muted-foreground">
        {trop ? `Votre offre ${offre(plan).nom} comprend ${max} département${max > 1 ? "s" : ""}. Dites-nous ${max > 1 ? "lesquels" : "lequel"} garder.` : max === 1 ? "Votre offre Essentiel donne accès à tous les biens de ce département." : "Vous pouvez en choisir une partie maintenant et compléter plus tard."} Un département se change {CHANGEMENT_JOURS} jours après l&apos;avoir choisi.
      </p>
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom ou numéro : Rhône, 69…" aria-label="Chercher un département" className="h-10 text-base sm:text-sm" />
          <ul className="mt-2 h-72 overflow-y-auto rounded-lg border bg-card p-1 lg:h-[26rem]">
            {liste.map((d) => {
              const on = deps.includes(d.code);
              return (
                <li key={d.code}>
                  <button type="button" role="checkbox" aria-checked={on} disabled={!on && plein && max > 1} onClick={() => basculer(d.code)} className={`flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-left text-sm hover:bg-accent disabled:opacity-45 ${on ? "font-semibold" : ""}`}>
                    <span className="w-8 shrink-0 tabular-nums text-muted-foreground">{d.code}</span>
                    <span className="flex-1">{d.nom}</span>
                    {on && (bloque(d.code) ? <Lock className="size-4 text-muted-foreground" /> : <Check className="size-4 text-beacon" />)}
                  </button>
                </li>
              );
            })}
            {!liste.length && <li className="px-3 py-4 text-sm text-muted-foreground">Aucun département à ce nom.</li>}
          </ul>
        </div>
        <div className="flex flex-col gap-5">
          <svg viewBox={`0 0 ${VUE.w} ${VUE.h}`} className="hidden max-h-[26rem] w-full sm:block" role="group" aria-label="Carte des départements">
            {formes.map((f) => {
              const on = deps.includes(f.code);
              return <path key={f.code} d={f.d} onClick={() => basculer(f.code)} strokeWidth="0.8" className={`cursor-pointer stroke-background transition-colors ${on ? "fill-beacon" : "fill-muted-foreground/25 hover:fill-muted-foreground/45"}`}><title>{nomDep(f.code)}</title></path>;
            })}
          </svg>
          <div>
            <p className="text-sm text-muted-foreground" role="status">{deps.length} sur {max} choisi{deps.length > 1 ? "s" : ""}</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {deps.map((d) => {
                const le = bloque(d);
                return (
                  <li key={d} className="flex items-center gap-1.5 rounded-full border bg-card py-1 pl-3 pr-1.5 text-sm">
                    <span className="font-medium">{nomDep(d)}</span>
                    {le ? <span className="pr-1.5 text-xs text-muted-foreground">fixe jusqu&apos;au {jour(le)}</span> : <button type="button" onClick={() => basculer(d)} aria-label={`Retirer ${nomDep(d)}`} className="grid size-6 place-items-center rounded-full hover:bg-accent"><X className="size-3.5" /></button>}
                  </li>
                );
              })}
            </ul>
            <div className="mt-5 space-y-3">
              <FormError>{error}</FormError>
              {fait ? (
                <div className="flex flex-wrap items-center gap-4"><p role="status" className="font-medium">C&apos;est enregistré.</p><Button asChild size="lg"><Link href="/carte">Ouvrir la carte</Link></Button></div>
              ) : (
                <Button size="lg" disabled={busy || !deps.length || !change} onClick={valider}>{busy ? "Enregistrement…" : premier ? `Valider et ouvrir la carte` : "Enregistrer"}</Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
