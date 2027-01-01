"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { FileText, Loader2, X } from "lucide-react";
import type { GeocodeHit } from "@/app/api/geocode/route";
import { FormError, useSubmit } from "@/components/auth/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FAISABILITES_ESSAI } from "@/config/offres";
import { avis } from "@/lib/avis";
import { appel } from "@/lib/client";
import { COULEURS } from "@/lib/faisabilite/dessin";
import { emprise } from "@/lib/faisabilite/geometrie";
import { MAX_PARCELLES, PROGRAMMES, type FaisabiliteResume, type Programme, type Terrain } from "@/lib/faisabilite/types";

const reference = (idu: string) => `${idu.slice(8, 10).replace(/^0/, "")} ${Number(idu.slice(10))}`;
const m2 = (v: number) => `${Math.round(v).toLocaleString("fr-FR")} m²`;
interface Apercu { terrain: Terrain; commune: string | null }

/** Plan du terrain : un clic sur une parcelle l'ajoute ou la retire. */
function PlanTerrain({ t, basculer, occupe }: { t: Terrain; basculer: (idu: string) => void; occupe: boolean }) {
  const [x0, y0, x1, y1] = emprise(t.parcelles.flatMap((p) => p.polygones.flatMap((g) => g[0]!)));
  const m = Math.max(15, Math.max(x1 - x0, y1 - y0) * 0.35);
  const d = (g: number[][][]) => g.map((r) => `M${r.map((p) => `${(p[0]! - x0 + m).toFixed(1)} ${(y1 + m - p[1]!).toFixed(1)}`).join("L")}Z`).join("");
  const u = Math.max(x1 - x0, y1 - y0) + 2 * m;
  return (
    <svg viewBox={`0 0 ${(x1 - x0 + 2 * m).toFixed(1)} ${(y1 - y0 + 2 * m).toFixed(1)}`} role="group" aria-label="Plan du terrain et des parcelles voisines" className={`block max-h-[26rem] w-full rounded-lg border bg-white ${occupe ? "opacity-60" : ""}`}>
      {[...t.voisines.map((p) => ({ p, on: false })), ...t.parcelles.map((p) => ({ p, on: true }))].map(({ p, on }) => (
        <path key={p.idu} d={p.polygones.map(d).join("")} fillRule="evenodd" fill={on ? COULEURS.projet : COULEURS.voisin} stroke={on ? COULEURS.limite : "#b4bab2"} strokeWidth={u * (on ? 0.005 : 0.003)} onClick={() => !occupe && basculer(p.idu)} className="cursor-pointer hover:brightness-95">
          <title>{`Parcelle ${reference(p.idu)} · ${p.contenance ? m2(p.contenance) : "surface inconnue"} : cliquer pour ${on ? "retirer" : "ajouter"}`}</title>
        </path>
      ))}
    </svg>
  );
}

export function Nouvelle({ depart, prete }: { depart: string[]; prete: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<GeocodeHit[]>([]);
  const [apercu, setApercu] = useState<Apercu | null>(null);
  const [charge, setCharge] = useState(false);
  const [souci, setSouci] = useState<string | null>(null);
  const [programme, setProgramme] = useState<Programme>("logements");
  const [demolir, setDemolir] = useState(true);
  const [souhaits, setSouhaits] = useState("");
  const [reglement, setReglement] = useState<{ nom: string; pages: string[] } | null>(null);
  const [lecture, setLecture] = useState(false);
  const { busy, submit, error } = useSubmit();
  const fichier = useRef<HTMLInputElement>(null);
  const etudes = useQuery({
    queryKey: ["faisabilites"],
    queryFn: async () => {
      const r = await fetch("/api/faisabilite");
      if (!r.ok) throw new Error("Liste indisponible");
      return (await r.json()) as { etudes: FaisabiliteResume[]; utilisees: number; max: number };
    },
    refetchInterval: (x) => (x.state.data?.etudes.some((e) => e.statut === "en_cours") ? 6000 : false),
  });

  async function charger(params: string) {
    setCharge(true);
    setSouci(null);
    try {
      const r = await fetch(`/api/faisabilite/terrain?${params}`);
      const j = (await r.json()) as Apercu & { error?: string };
      if (r.ok) setApercu(j);
      else setSouci(j.error ?? "Terrain indisponible.");
    } catch {
      setSouci("Connexion impossible. Vérifiez votre accès à Internet.");
    }
    setCharge(false);
  }
  const premiere = useRef(false);
  useEffect(() => {
    if (premiere.current || !depart.length) return;
    premiere.current = true;
    void charger(`idus=${depart.join(",")}`);
  }, [depart]);
  useEffect(() => {
    if (q.trim().length < 3) return setHits([]);
    const annule = new AbortController();
    const t = setTimeout(() => {
      appel<{ hits: GeocodeHit[] }>(`/api/geocode?q=${encodeURIComponent(q.trim())}`, { signal: annule.signal }).then((j) => setHits(j.hits.filter((h) => h.kind !== "municipality")), (e: Error) => { if (!annule.signal.aborted) avis(e.message); });
    }, 250);
    return () => { clearTimeout(t); annule.abort(); };
  }, [q]);

  const idus = apercu?.terrain.parcelles.map((p) => p.idu) ?? [];
  function basculer(idu: string) {
    const suite = idus.includes(idu) ? idus.filter((i) => i !== idu) : [...idus, idu];
    if (suite.length && suite.length <= MAX_PARCELLES) void charger(`idus=${suite.join(",")}`);
    else if (suite.length) setSouci(`Une étude porte sur ${MAX_PARCELLES} parcelles au plus.`);
  }
  async function lirePdf(f: File | undefined) {
    if (!f) return;
    setLecture(true);
    setSouci(null);
    try {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const { text } = await extractText(await getDocumentProxy(new Uint8Array(await f.arrayBuffer())), { mergePages: false });
      const n = text.reduce((s, p) => s + p.length, 0);
      if (n < 1000) setSouci("Ce PDF ne contient pas de texte lisible : c'est sans doute un scan.");
      else if (n > 3_500_000 || text.length > 1500) setSouci("Ce PDF est trop long. Gardez seulement la partie du règlement qui concerne votre zone.");
      else setReglement({ nom: f.name.slice(0, 200), pages: text.map((p) => p.slice(0, 40_000)) });
    } catch {
      setSouci("Ce fichier n'a pas pu être lu. Choisissez un PDF.");
    }
    setLecture(false);
    if (fichier.current) fichier.current.value = "";
  }
  async function lancer() {
    const r = await submit("/api/faisabilite", { idus, programme, souhaits, demolir, ...(reglement ? { reglement } : {}) });
    if (r.ok) router.push(`/faisabilite/${(r as unknown as { id: string }).id}`);
  }
  const choix = "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border bg-card px-3 py-2 text-sm has-checked:border-beacon has-checked:bg-accent has-checked:font-medium has-focus-visible:ring-2 has-focus-visible:ring-ring";

  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-6">
      <Link href="/carte" className="text-sm text-muted-foreground hover:underline">← Carte</Link>
      <h1 className="titre mt-2 text-4xl font-bold">Étude de faisabilité</h1>
      <p className="mt-3 max-w-[65ch] leading-relaxed text-muted-foreground">Sélectionnez un terrain. Conforva analyse le règlement du PLU et les contraintes, puis compare jusqu&apos;à trois projets avec plans et surfaces. L&apos;étude prend une à quatre minutes.</p>
      {!prete && <p className="mt-5 rounded-lg border bg-muted px-4 py-3 text-sm">Les études ouvrent bientôt. Vous pouvez déjà préparer votre terrain.</p>}

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <section aria-labelledby="f-terrain">
          <h2 id="f-terrain" className="text-lg font-semibold">Le terrain</h2>
          <div className="relative mt-3">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Adresse ou référence : 74010 AB 123" aria-label="Adresse ou référence cadastrale" className="h-11 text-base sm:text-sm" />
            {hits.length > 0 && (
              <ul className="absolute inset-x-0 top-12 z-10 max-h-72 overflow-y-auto rounded-lg border bg-popover p-1 shadow-lg">
                {hits.map((h, i) => (
                  <li key={i}><button type="button" className="min-h-10 w-full rounded-md px-3 py-1.5 text-left text-sm hover:bg-accent" onClick={() => { setQ(""); setHits([]); void charger(h.idu ? `idus=${h.idu}` : `lon=${h.lng}&lat=${h.lat}`); }}>
                    {h.label}{h.context && <span className="block text-xs text-muted-foreground">{h.context}</span>}
                  </button></li>
                ))}
              </ul>
            )}
          </div>
          {apercu ? (
            <div className="mt-4">
              <PlanTerrain t={apercu.terrain} basculer={basculer} occupe={charge} />
              <p className="mt-3 text-sm" role="status"><strong>{m2(apercu.terrain.surface)}</strong>{apercu.commune ? ` à ${apercu.commune}` : ""}, {idus.length > 1 ? `parcelles ${idus.map(reference).join(", ")}` : `parcelle ${idus.map(reference).join("")}`}{charge && <Loader2 className="ml-2 inline size-4 animate-spin" />}</p>
              <p className="mt-1 text-sm text-muted-foreground">Cliquez sur une parcelle voisine pour l&apos;ajouter, ou sur une parcelle verte pour la retirer.</p>
            </div>
          ) : (
            <div className="mt-4 grid h-64 place-items-center rounded-lg border border-dashed px-6 text-center text-sm text-muted-foreground">{charge ? <Loader2 className="size-5 animate-spin" /> : "Cherchez une adresse, ou ouvrez une fiche sur la carte et choisissez « Étude de faisabilité »."}</div>
          )}
          {souci && <div className="mt-3"><FormError>{souci}</FormError></div>}
        </section>

        <section aria-labelledby="f-projet" className="space-y-6">
          <h2 id="f-projet" className="text-lg font-semibold">Le projet</h2>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Vous voulez construire</legend>
            <div className="grid gap-2">
              {(Object.entries(PROGRAMMES) as [Programme, string][]).map(([k, v]) => <label key={k} className={choix}><input type="radio" name="programme" checked={programme === k} onChange={() => setProgramme(k)} className="size-4 accent-[var(--beacon)]" />{v}</label>)}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">S&apos;il y a déjà des bâtiments</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className={choix}><input type="radio" name="bati" checked={demolir} onChange={() => setDemolir(true)} className="size-4 accent-[var(--beacon)]" />Les démolir</label>
              <label className={choix}><input type="radio" name="bati" checked={!demolir} onChange={() => setDemolir(false)} className="size-4 accent-[var(--beacon)]" />Les garder</label>
            </div>
          </fieldset>
          <div>
            <label htmlFor="f-souhaits" className="mb-2 block text-sm font-medium">Vos souhaits <span className="font-normal text-muted-foreground">(facultatif)</span></label>
            <textarea id="f-souhaits" value={souhaits} maxLength={800} rows={3} onChange={(e) => setSouhaits(e.target.value)} placeholder="Des petits logements, un commerce au rez-de-chaussée, garder les arbres…" className="w-full rounded-md border border-input bg-card px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm" />
          </div>
          <div>
            <p className="text-sm font-medium">Règlement d&apos;urbanisme</p>
            {reglement ? (
              <p className="mt-2 flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm"><FileText className="size-4 shrink-0" /><span className="min-w-0 flex-1 truncate">{reglement.nom}</span><span className="shrink-0 text-muted-foreground">{reglement.pages.length} pages</span><button type="button" aria-label="Retirer ce règlement" onClick={() => setReglement(null)} className="grid size-7 place-items-center rounded hover:bg-accent"><X className="size-4" /></button></p>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">Nous allons le chercher sur le site officiel. Vous l&apos;avez déjà ? <button type="button" disabled={lecture} onClick={() => fichier.current?.click()} className="font-medium text-foreground underline underline-offset-4">{lecture ? "Lecture en cours…" : "Ajoutez le PDF"}</button></p>
            )}
            <input ref={fichier} type="file" accept="application/pdf,.pdf" className="hidden" aria-label="Règlement d'urbanisme en PDF" onChange={(e) => void lirePdf(e.target.files?.[0])} />
          </div>
          <div className="space-y-3">
            <FormError>{error}</FormError>
            <Button size="lg" disabled={!prete || !idus.length || busy || charge || lecture} onClick={lancer}>{busy ? <><Loader2 className="animate-spin" /> Envoi…</> : "Lancer l'étude"}</Button>
            {etudes.data && <p className="text-sm text-muted-foreground">{etudes.data.utilisees} étude{etudes.data.utilisees > 1 ? "s" : ""} sur {etudes.data.max} {etudes.data.max === FAISABILITES_ESSAI ? "pendant l'essai gratuit" : "ce mois-ci"}.</p>}
          </div>
        </section>
      </div>

      {!!etudes.data?.etudes.length && (
        <section className="mt-14">
          <h2 className="text-lg font-semibold">Vos études</h2>
          <ul className="mt-3 divide-y rounded-lg border bg-card">
            {etudes.data.etudes.map((e) => (
              <li key={e.id}><Link href={`/faisabilite/${e.id}`} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm hover:bg-accent">
                <span className="min-w-0 flex-1 basis-56 font-medium">{e.titre}</span>
                <span className="text-muted-foreground">{PROGRAMMES[e.programme]}</span>
                <span className="text-muted-foreground">{new Date(e.creeLe * 1000).toLocaleDateString("fr-FR")}</span>
                {e.statut !== "termine" && <span className={e.statut === "erreur" ? "text-destructive" : "text-beacon"}>{e.statut === "erreur" ? "Échec" : "En cours"}</span>}
              </Link></li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
