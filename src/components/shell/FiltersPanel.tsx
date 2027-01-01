"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DPE_COLORS, PLU_COLORS, PLU_LABELS } from "@/config/layers";
import { MODULES } from "@/config/modules";
import { debutVentes } from "@/lib/data/dvf";
import { describeFilters } from "@/lib/filter-labels";
import { DPE_LABELS, FLAGS, parseNumber, PLU_TYPES, USAGES, USAGE_LABELS, type Filters } from "@/lib/filters";
import { useUi } from "@/lib/store";
import { useMatchCount } from "./ResultsPanel";

type Range = [number | null, number | null] | undefined;
type Preset = [label: string, min: number | null, max: number | null];

/** Champ qui s'applique à la carte sur ENTRÉE (ou quand on le quitte) : pas de rechargement à chaque frappe. */
function CommitInput({ value, onCommit, className, ...rest }: { value: string; onCommit: (v: string) => void; className?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const commit = () => v !== value && onCommit(v);
  return (
    <Input
      {...rest}
      value={v}
      className={className}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}

function Pill({ on, onClick, children, title }: { on: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} title={title} className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${on ? "border-beacon bg-beacon text-beacon-foreground" : "bg-card hover:bg-accent"}`}>
      {children}
    </button>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium">{label}</p>
      {hint && <p className="-mt-0.5 mb-1 text-[11px] leading-snug text-muted-foreground">{hint}</p>}
      {children}
    </div>
  );
}

/** Fourchettes prêtes à cliquer, puis « de … à … » pour une valeur précise. */
function RangeField({ label, hint, value, onChange, unit, presets = [], plain }: { label: string; hint?: string; value: Range; onChange: (v: Range) => void; unit?: string; presets?: Preset[]; plain?: boolean }) {
  const show = (n: number | null | undefined) => (n === null || n === undefined ? "" : plain ? String(n) : n.toLocaleString("fr-FR"));
  const set = (i: 0 | 1, raw: string) => {
    const next: [number | null, number | null] = [value?.[0] ?? null, value?.[1] ?? null];
    next[i] = parseNumber(raw);
    onChange(next[0] === null && next[1] === null ? undefined : next);
  };
  const wrong = value && value[0] !== null && value[1] !== null && value[0] > value[1];
  return (
    <Field label={label} hint={hint}>
      {presets.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1">
          {presets.map(([l, a, b]) => {
            const on = value?.[0] === a && value?.[1] === b;
            return <Pill key={l} on={on} onClick={() => onChange(on ? undefined : [a, b])}>{l}</Pill>;
          })}
        </div>
      )}
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        de <CommitInput inputMode="decimal" placeholder="min" aria-label={`${label} minimum`} value={show(value?.[0])} onCommit={(v) => set(0, v)} className="h-8 text-xs text-foreground" />
        à <CommitInput inputMode="decimal" placeholder="max" aria-label={`${label} maximum`} value={show(value?.[1])} onCommit={(v) => set(1, v)} className="h-8 text-xs text-foreground" />
        {unit && <span className="shrink-0">{unit}</span>}
      </div>
      {wrong && <p className="mt-1 text-[11px] text-destructive">Le minimum est plus grand que le maximum : aucun bien ne peut correspondre.</p>}
    </Field>
  );
}

function Pills<T extends string>({ label, hint, options, value, onChange, render }: { label: string; hint?: string; options: readonly T[]; value: T[] | undefined; onChange: (v: T[] | undefined) => void; render: (o: T) => React.ReactNode }) {
  const sel = new Set(value ?? []);
  return (
    <Field label={label} hint={hint}>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => (
          <Pill key={o} on={sel.has(o)} onClick={() => { const n = new Set(sel); if (n.has(o)) n.delete(o); else n.add(o); onChange(n.size ? options.filter((x) => n.has(x)) : undefined); }}>
            {render(o)}
          </Pill>
        ))}
      </div>
    </Field>
  );
}

function Section({ title, keys, filters, open, children }: { title: string; keys: (keyof Filters)[]; filters: Filters; open?: boolean; children: React.ReactNode }) {
  const n = keys.filter((k) => filters[k] !== undefined).length;
  return (
    <details open={open || n > 0 || undefined} className="group rounded-lg border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <span>{title}{n > 0 && <span className="ml-2 rounded-full bg-beacon px-1.5 py-0.5 text-[10px] text-beacon-foreground">{n}</span>}</span>
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-3 border-t px-3 py-3">{children}</div>
    </details>
  );
}

const Swatch = ({ color }: { color: string }) => <i className="inline-block size-2.5 rounded-sm" style={{ background: color }} />;

const FLAG_TEXT: Record<(typeof FLAGS)[number], [label: string, hint: string]> = {
  divisible: ["Terrain à diviser", "Maison dont le jardin forme un lot d'au moins 500 m², accessible depuis la rue."],
  dent_creuse: ["Dent creuse", "Terrain vide en zone constructible, entouré de maisons et donnant sur la rue."],
  monopropriete: ["Immeuble à un seul propriétaire", "Trois logements ou plus, détenus par une seule société, sans copropriété."],
  passoire: ["Logement énergivore", "Au moins un logement classé F ou G."],
};
const SCORES: [string, number][] = [["Au moins modérée", 30], ["Bonne", 45], ["Forte", 60]];
const same = (a: Filters, b: Filters) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
const ago = (years: number) => { const d = new Date(); d.setFullYear(d.getFullYear() - years); return d.toISOString().slice(0, 10); };

export function FiltersPanel() {
  const { filters, setFilters, module, setLeftTab } = useUi();
  const count = useMatchCount();
  const patch = (p: Partial<Record<keyof Filters, unknown>>) =>
    setFilters(Object.fromEntries(Object.entries({ ...filters, ...p }).filter(([, v]) => v !== undefined && v !== "")) as Filters);
  const set = <K extends keyof Filters>(k: K, v: Filters[K] | undefined) => patch({ [k]: v });
  const active = describeFilters(filters);
  const flag = (f: (typeof FLAGS)[number]) => {
    const n = new Set(filters.flags ?? []);
    if (n.has(f)) n.delete(f);
    else n.add(f);
    set("flags", n.size ? [...n] : undefined);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {active.length > 0 && (
        <div className="space-y-2 rounded-lg border border-beacon/40 bg-accent/60 p-2.5" data-testid="active-filters">
          <div className="flex flex-wrap gap-1">
            {active.map((a) => (
              <button key={a.key} type="button" onClick={() => set(a.key, undefined)} title="Retirer ce critère" className="inline-flex items-center gap-1 rounded-full bg-beacon px-2 py-0.5 text-left text-[11px] text-beacon-foreground hover:opacity-85">
                {a.label} <X className="size-3 shrink-0" />
              </button>
            ))}
          </div>
          <p className="text-xs" data-testid="match-count">
            {count.loading ? <Loader2 className="inline size-3 animate-spin" /> : null} <strong>{count.text}</strong>
          </p>
          <div className="flex gap-1.5">
            <Button size="sm" type="button" className="flex-1" onClick={() => setLeftTab("resultats")}>Voir la liste</Button>
            <Button size="sm" type="button" variant="outline" onClick={() => setFilters({})}>Tout effacer</Button>
          </div>
        </div>
      )}

      <form className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1" onSubmit={(e) => e.preventDefault()}>
        <div>
          <p className="mb-1.5 text-xs font-semibold">Recherches toutes prêtes</p>
          <div className="space-y-1">
            {MODULES[module].ready.map((q) => {
              const on = same(filters, q.filters);
              return (
                <button key={q.label} type="button" aria-pressed={on} onClick={() => setFilters(on ? {} : q.filters)} className={`block w-full rounded-lg border px-3 py-1.5 text-left transition-colors ${on ? "border-beacon bg-accent" : "bg-card hover:bg-accent"}`}>
                  <span className="block text-sm font-medium">{q.label}</span>
                  <span className="block text-[11px] text-muted-foreground">{q.hint}</span>
                </button>
              );
            })}
          </div>
        </div>
        <p className="pt-1 text-xs font-semibold">Ou choisissez vos critères</p>

        <Section title="Le bien" keys={["usages", "terrainNu", "surfParcelle", "emprise", "surfLibre", "logements", "annee"]} filters={filters} open>
          <Field label="Type de bien">
            <div className="flex flex-wrap gap-1">
              {USAGES.map((u) => {
                const on = Boolean(filters.usages?.includes(u));
                return <Pill key={u} on={on} onClick={() => { const n = on ? filters.usages!.filter((x) => x !== u) : [...(filters.usages ?? []), u]; patch({ usages: n.length ? n : undefined, terrainNu: undefined }); }}>{USAGE_LABELS[u]}</Pill>;
              })}
              <Pill on={Boolean(filters.terrainNu)} onClick={() => patch({ terrainNu: filters.terrainNu ? undefined : true, usages: undefined })}>Terrain nu</Pill>
            </div>
          </Field>
          <RangeField label="Surface du terrain" unit="m²" value={filters.surfParcelle} onChange={(v) => set("surfParcelle", v)}
            presets={[["moins de 500", null, 500], ["500 à 1 000", 500, 1000], ["1 000 à 5 000", 1000, 5000], ["5 000 à 10 000", 5000, 10000], ["plus de 10 000", 10000, null]]} />
          <RangeField label="Terrain encore libre" hint="Ce qui reste une fois les bâtiments retirés." unit="m²" value={filters.surfLibre} onChange={(v) => set("surfLibre", v)}
            presets={[["500 et plus", 500, null], ["1 500 et plus", 1500, null], ["5 000 et plus", 5000, null]]} />
          <RangeField label="Bâtiments au sol" hint="Place occupée par les bâtiments, pas la surface habitable." unit="m²" value={filters.emprise} onChange={(v) => set("emprise", v)} />
          <RangeField label="Nombre de logements" value={filters.logements} onChange={(v) => set("logements", v)} presets={[["1", 1, 1], ["2 à 5", 2, 5], ["6 à 20", 6, 20], ["plus de 20", 21, null]]} />
          <RangeField label="Année de construction" plain value={filters.annee} onChange={(v) => set("annee", v)} presets={[["avant 1950", null, 1949], ["1950 à 1990", 1950, 1990], ["depuis 1991", 1991, null]]} />
        </Section>

        <Section title="Prix et ventes" keys={["prix", "prixM2", "venduApres", "venduAvant", "sansVente", "detention"]} filters={filters}>
          <Field label="Dernière vente" hint={`Ventes enregistrées depuis ${debutVentes()}.`}>
            <div className="flex flex-wrap gap-1">
              {([["moins d'un an", 1], ["moins de 2 ans", 2]] as const).map(([l, y]) => {
                const on = filters.venduApres === ago(y) && !filters.venduAvant;
                return <Pill key={l} on={on} onClick={() => patch({ venduApres: on ? undefined : ago(y), venduAvant: undefined, sansVente: undefined })}>{l}</Pill>;
              })}
              {(() => { const on = filters.venduAvant === ago(3) && !filters.venduApres; return <Pill on={on} onClick={() => patch({ venduAvant: on ? undefined : ago(3), venduApres: undefined, sansVente: undefined })}>plus de 3 ans</Pill>; })()}
              <Pill on={Boolean(filters.sansVente)} title="Aucune vente enregistrée sur cette parcelle" onClick={() => patch({ sansVente: filters.sansVente ? undefined : true, venduApres: undefined, venduAvant: undefined })}>aucune vente connue</Pill>
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              du <Input type="date" aria-label="Vendu à partir du" value={filters.venduApres ?? ""} onChange={(e) => patch({ venduApres: e.target.value || undefined, sansVente: undefined })} className="h-8 px-1.5 text-xs text-foreground" />
              au <Input type="date" aria-label="Vendu jusqu'au" value={filters.venduAvant ?? ""} onChange={(e) => patch({ venduAvant: e.target.value || undefined, sansVente: undefined })} className="h-8 px-1.5 text-xs text-foreground" />
            </div>
          </Field>
          <RangeField label="Prix de la dernière vente" unit="€" value={filters.prix} onChange={(v) => set("prix", v)} presets={[["moins de 200 000", null, 200000], ["200 000 à 500 000", 200000, 500000], ["plus de 500 000", 500000, null]]} />
          <RangeField label="Prix au m²" unit="€/m²" value={filters.prixM2} onChange={(v) => set("prixM2", v)} presets={[["moins de 2 500", null, 2500], ["2 500 à 5 000", 2500, 5000], ["plus de 5 000", 5000, null]]} />
        </Section>

        <Section title="Énergie" keys={["dpe"]} filters={filters}>
          <Pills label="Étiquette énergie (DPE)" hint="Dernier diagnostic connu sur la parcelle." options={DPE_LABELS} value={filters.dpe} onChange={(v) => set("dpe", v)} render={(o) => <span className="inline-flex items-center gap-1"><Swatch color={DPE_COLORS[o]} />{o}</span>} />
        </Section>

        <Section title="Urbanisme" keys={["plu"]} filters={filters}>
          <Pills label="Ce que permet la zone (PLU)" options={PLU_TYPES} value={filters.plu} onChange={(v) => set("plu", v)} render={(o) => <span className="inline-flex items-center gap-1"><Swatch color={PLU_COLORS[o]} />{PLU_LABELS[o]}</span>} />
        </Section>

        <Section title="Propriétaire" keys={["pm", "copro", "pmNom", "pmForme"]} filters={filters}>
          <Field label="Qui possède ?">
            <div className="flex flex-wrap gap-1">
              {([["societes", "Une société privée"], ["oui", "Société ou public"], ["non", "Ni société ni public"]] as const).map(([v, l]) => <Pill key={v} on={filters.pm === v} onClick={() => set("pm", filters.pm === v ? undefined : v)}>{l}</Pill>)}
            </div>
          </Field>
          <Field label="Copropriété">
            <div className="flex gap-1">
              {([["oui", "Oui"], ["non", "Non"]] as const).map(([v, l]) => <Pill key={v} on={filters.copro === v} onClick={() => set("copro", filters.copro === v ? undefined : v)}>{l}</Pill>)}
            </div>
          </Field>
          <Field label="Nom de la société ou de l'organisme" hint="Les noms des particuliers ne sont pas publics.">
            <CommitInput className="h-8 text-xs" placeholder="ex. SCI Les…" aria-label="Nom du propriétaire" value={filters.pmNom ?? ""} onCommit={(v) => set("pmNom", v.trim().length >= 2 ? v.trim() : undefined)} />
          </Field>
          <Field label="Forme juridique">
            <CommitInput className="h-8 text-xs" placeholder="ex. Société civile immobilière" aria-label="Forme juridique" value={filters.pmForme ?? ""} onCommit={(v) => set("pmForme", v.trim().length >= 2 ? v.trim() : undefined)} />
          </Field>
        </Section>

        <Section title="Potentiel" keys={["scoreMin", "flags"]} filters={filters}>
          <Field label="Probabilité de vente" hint="Estimation Conforva, à prendre comme une indication.">
            <div className="flex flex-wrap gap-1">{SCORES.map(([l, v]) => <Pill key={v} on={filters.scoreMin === v} onClick={() => set("scoreMin", filters.scoreMin === v ? undefined : v)}>{l}</Pill>)}</div>
          </Field>
          <Field label="Opportunités repérées">
            <div className="space-y-1">
              {(["divisible", "dent_creuse", "monopropriete", "passoire"] as const).map((f) => {
                const on = Boolean(filters.flags?.includes(f));
                return (
                  <button key={f} type="button" aria-pressed={on} onClick={() => flag(f)} className={`block w-full rounded-md border px-2.5 py-1.5 text-left transition-colors ${on ? "border-beacon bg-accent" : "hover:bg-accent"}`}>
                    <span className="block text-xs font-medium">{FLAG_TEXT[f][0]}</span>
                    <span className="block text-[11px] leading-snug text-muted-foreground">{FLAG_TEXT[f][1]}</span>
                  </button>
                );
              })}
            </div>
          </Field>
        </Section>
      </form>
    </div>
  );
}
