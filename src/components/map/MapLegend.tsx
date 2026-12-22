"use client";

import { DATA_ZOOM, LAYERS, PARCEL_ZOOM, themeById, THEMES, type LegendEntry, type ThemeId } from "@/config/layers";
import { useUi } from "@/lib/store";

function Entries({ list }: { list: LegendEntry[] }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1">
      {list.map((e) => (
        <li key={e.label} className="inline-flex items-center gap-1.5"><i className="inline-block size-3 rounded-sm border border-black/10" style={{ background: e.color }} />{e.label}</li>
      ))}
    </ul>
  );
}

/** Légende posée sur la carte : ce que les couleurs veulent dire, et le choix de ce qui colore la carte. */
export function MapLegend() {
  const { theme, setTheme, filters, layers, viewport } = useUi();
  if (!viewport || viewport.zoom < DATA_ZOOM) return null;
  const filtered = Object.keys(filters).length > 0;
  const far = viewport.zoom < PARCEL_ZOOM;
  const t = themeById(theme);
  return (
    <div className="absolute bottom-10 left-3 z-10 w-72 max-w-[calc(100%-5rem)] space-y-2 rounded-xl border bg-card/95 p-3 text-xs shadow-md backdrop-blur" data-testid="map-legend">
      {filtered ? (
        <>
          <p className="font-semibold">Résultats de vos filtres</p>
          <p className="flex items-center gap-1.5"><i className="inline-block size-3 rounded-sm bg-[#8566ff]" />{far ? "Le chiffre indique combien de biens il y a dans le secteur." : "Biens qui correspondent à tous vos critères."}</p>
        </>
      ) : (
        <>
          <label className="flex items-center justify-between gap-2 font-semibold">
            Couleurs
            <select value={theme} onChange={(e) => setTheme(e.target.value as ThemeId)} className="h-7 min-w-0 flex-1 rounded-md border bg-card px-1.5 text-xs font-medium" aria-label="Colorer la carte par">
              {THEMES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </select>
          </label>
          {t.legend.length > 0 && <Entries list={t.legend} />}
        </>
      )}
      {LAYERS.filter((l) => layers[l.id] && l.legend && (l.id !== "batiments" || viewport.zoom >= 15)).map((l) => (
        <div key={l.id} className="border-t pt-2"><p className="mb-1 font-semibold">{l.label}</p><Entries list={l.legend!} /></div>
      ))}
    </div>
  );
}
