"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useAcces } from "@/components/offres/contexte";
import { DATA_ZOOM } from "@/config/layers";
import { empriseDep, nomDep } from "@/lib/geo/departements";
import { pointInGeometry } from "@/lib/parcelle/geo";
import { useUi } from "@/lib/store";

type Contours = GeoJSON.FeatureCollection<GeoJSON.MultiPolygon, { code: string }>;

/** Rappel affiché quand la carte regarde un endroit hors des départements choisis. */
export function ZoneHint() {
  const { deps } = useAcces();
  const viewport = useUi((s) => s.viewport);
  const q = useQuery({ queryKey: ["contours"], enabled: deps !== null, staleTime: Infinity, queryFn: async () => (await (await fetch("/departements.geojson")).json()) as Contours });
  if (!deps?.length || !q.data || !viewport || viewport.zoom < DATA_ZOOM) return null;
  const [w, s, e, n] = viewport.bbox;
  const vus = [[(w + e) / 2, (s + n) / 2], [w, s], [w, n], [e, s], [e, n]] as [number, number][];
  if (q.data.features.some((f) => deps.includes(f.properties.code) && vus.some((p) => pointInGeometry(p, f.geometry)))) return null;
  const revenir = (d: string) => {
    const b = empriseDep(d);
    if (b) useUi.getState().fly((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 9.5);
  };
  return (
    <div className="pointer-events-none absolute inset-x-0 top-16 z-10 flex justify-center px-3" data-testid="zone-hint">
      <div className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border bg-card/95 px-4 py-2 text-sm shadow-lg backdrop-blur">
        <span>Vous êtes hors de {deps.length > 1 ? "vos départements" : "votre département"}.</span>
        {deps.map((d) => <Button key={d} size="sm" variant={deps.length > 1 ? "outline" : "default"} onClick={() => revenir(d)}>{deps.length > 1 ? nomDep(d) : `Revenir : ${nomDep(d)}`}</Button>)}
      </div>
    </div>
  );
}
