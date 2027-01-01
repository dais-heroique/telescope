"use client";

import { Map as MapIcon, Satellite, SquareDashed } from "lucide-react";
import { AddressSearch } from "./AddressSearch";
import { Modules } from "./Header";
import { FiltersPanel } from "./FiltersPanel";
import { ResultsPanel } from "./ResultsPanel";
import { Switch } from "@/components/ui/switch";
import { LAYERS, LAYER_GROUPS, THEMES, type LayerDef } from "@/config/layers";
import { useUi, type Basemap } from "@/lib/store";

const BASEMAPS: { id: Basemap; label: string; icon: typeof MapIcon }[] = [
  { id: "plan", label: "Plan", icon: MapIcon },
  { id: "satellite", label: "Satellite", icon: Satellite },
  { id: "cadastre", label: "Cadastre", icon: SquareDashed },
];

export function LeftPanel() {
  const { leftTab, setLeftTab, filters, zone, leftOpen } = useUi();
  const n = Object.keys(filters).length;
  return (
    <aside className={`flex w-80 max-w-[88vw] shrink-0 flex-col gap-3 overflow-hidden border-r bg-card p-3 max-md:absolute max-md:inset-y-0 max-md:left-0 max-md:z-30 max-md:shadow-xl ${leftOpen === null ? "max-md:hidden" : ""}`} aria-label="Recherche, filtres, carte et résultats">
      <AddressSearch />
      <Modules className="shrink-0 flex-wrap md:hidden" />
      <div role="tablist" className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1 text-xs font-medium">
        {([["filtres", `Filtres${n ? ` (${n})` : ""}`], ["carte", "Carte"], ["resultats", zone ? "Liste · zone" : "Liste"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={leftTab === k} onClick={() => setLeftTab(k)} className={`rounded-md px-2 py-1 transition-colors ${leftTab === k ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{l}</button>
        ))}
      </div>
      {leftTab === "filtres" && <FiltersPanel />}
      {leftTab === "resultats" && <ResultsPanel />}
      {leftTab === "carte" && <MapPanel />}
    </aside>
  );
}

function MapPanel() {
  const { basemap, setBasemap, layers, toggleLayer, theme, setTheme, resultOpacity, setResultOpacity, filters } = useUi();
  const filtered = Object.keys(filters).length > 0;
  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
      <section>
        <p className="mb-2 text-sm font-semibold">Fond</p>
        <div className="grid grid-cols-3 gap-1">
          {BASEMAPS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setBasemap(id)} aria-pressed={basemap === id} className={`flex flex-col items-center gap-1 rounded-md border px-2 py-2 text-xs transition-colors ${basemap === id ? "border-beacon bg-accent font-medium" : "hover:bg-accent"}`}>
              <Icon className="size-4" />{label}
            </button>
          ))}
        </div>
      </section>

      <section>
        <p className="mb-1 text-sm font-semibold">Colorer la carte par</p>
        {filtered && <p className="mb-2 rounded-md bg-muted p-2 text-[11px]">Vos filtres sont actifs : la carte montre leurs résultats en vert. Effacez-les pour retrouver ces couleurs.</p>}
        <div role="radiogroup" className="space-y-1">
          {THEMES.map((t) => (
            <button key={t.id} role="radio" aria-checked={theme === t.id} onClick={() => setTheme(t.id)} className={`block w-full rounded-lg border px-3 py-1.5 text-left transition-colors ${theme === t.id ? "border-beacon bg-accent" : "hover:bg-accent"}`}>
              <span className="flex items-center justify-between gap-2 text-sm font-medium">
                {t.label}
                <span className="flex">{t.legend.map((e) => <i key={e.label} className="inline-block h-3 w-3" style={{ background: e.color }} />)}</span>
              </span>
              <span className="block text-[11px] text-muted-foreground">{t.description}</span>
              {theme === t.id && t.note && <span className="mt-1 block text-[11px] text-muted-foreground">{t.note}</span>}
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <p className="text-sm font-semibold">Afficher aussi</p>
        {(Object.entries(LAYER_GROUPS) as [LayerDef["group"], string][]).map(([g, label]) => (
          <div key={g}>
            <p className="mb-0.5 text-[11px] font-medium text-muted-foreground">{label}</p>
            <ul>
              {LAYERS.filter((l) => l.group === g).map((l) => (
                <li key={l.id}>
                  <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-accent">
                    {l.label}
                    <Switch checked={Boolean(layers[l.id])} onCheckedChange={() => toggleLayer(l.id)} aria-label={l.label} />
                  </label>
                  {layers[l.id] && l.hint && <p className="mb-1 ml-1.5 text-[11px] leading-snug text-muted-foreground">{l.hint}</p>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section>
        <div className="mb-1 flex items-center justify-between">
          <label htmlFor="result-opacity" className="text-sm font-semibold">Intensité des couleurs</label>
          <span className="text-xs tabular-nums text-muted-foreground">{Math.round(resultOpacity * 100)} %</span>
        </div>
        <input
          id="result-opacity" type="range" min={10} max={100} step={5} value={Math.round(resultOpacity * 100)}
          onChange={(e) => setResultOpacity(Number(e.target.value) / 100)}
          className="w-full accent-[var(--beacon)]" aria-label="Opacité des résultats sur la carte" data-testid="result-opacity"
        />
        <p className="text-[11px] text-muted-foreground">Plus bas = plus transparent, pratique pour une capture d&apos;écran.</p>
      </section>
    </div>
  );
}
