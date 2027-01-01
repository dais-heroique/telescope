"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Fenetre } from "@/components/ui/fenetre";
import { Input } from "@/components/ui/input";
import { appel, envoi } from "@/lib/client";
import { MAX_PARCELLES } from "@/lib/faisabilite/types";
import { useDebounced } from "@/lib/hooks";
import { fmtM2 } from "@/lib/parcelle/format";
import { useUi } from "@/lib/store";

interface Cluster { idus: string[]; n: number; owners: number; surface: number; surfaceLibre: number; zone: string | null; lon: number; lat: number; adresse: string | null; floorArea: number }
interface Res { clusters: Cluster[]; assumptions: { emprise: number; niveaux: number; rendement: number }; truncated: boolean }

/** Agrégation de parcelles contiguës (module Promoteurs) avec surface constructible indicative. */
export function ClustersDialog({ body, onClose }: { body: Record<string, unknown>; onClose: () => void }) {
  const [minArea, setMinArea] = useState(2000);
  const min = useDebounced(minArea, 500);
  const { select, fly } = useUi();
  const q = useQuery({ queryKey: ["clusters", body, min], queryFn: () => appel<Res>("/api/promoteurs", envoi("POST", { ...body, sort: undefined, minArea: min })) });
  return (
    <Fenetre titre="Parcelles contiguës" onClose={onClose}>
        <p className="mb-3 text-xs text-muted-foreground">Groupes de parcelles voisines parmi les biens de votre liste.</p>
        <label className="mb-3 flex items-center gap-2 text-xs">Surface cumulée minimale (m²)<Input type="number" className="h-8 w-28" value={minArea} onChange={(e) => setMinArea(Number(e.target.value) || 0)} /></label>
        {q.isLoading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Calcul…</p>}
        {q.error && <p className="text-sm text-destructive">{(q.error as Error).message}</p>}
        {q.data && (
          <>
            <ul className="space-y-1.5">
              {q.data.clusters.length === 0 && <li className="text-sm text-muted-foreground">Aucun groupe contigu ne correspond.</li>}
              {q.data.clusters.map((c) => (
                <li key={c.idus[0]}>
                  <button className="w-full rounded-lg border p-2 text-left text-xs hover:bg-accent" onClick={() => { select({ idu: c.idus[0] }); fly(c.lon, c.lat, 17); onClose(); }}>
                    <span className="block text-sm font-medium">{c.n} parcelles · {fmtM2(c.surface)}{c.zone ? ` · zone ${c.zone}` : ""}</span>
                    <span className="block text-muted-foreground">{c.adresse ?? c.idus[0]} · {c.owners > 1 ? `au plus ${c.owners} propriétaires` : "1 propriétaire"} · libre {fmtM2(c.surfaceLibre)}</span>
                    <span className="block">{c.zone === "A" || c.zone === "N" ? "Zone agricole ou naturelle : constructions très limitées" : <>Surface de plancher indicative : <strong>≈ {c.floorArea.toLocaleString("fr-FR")} m²</strong></>}</span>
                  </button>
                  {c.n <= MAX_PARCELLES && <Link href={`/faisabilite?p=${c.idus.join(",")}`} className="mt-1 inline-block px-2 text-xs font-medium underline underline-offset-4">Étudier ce terrain</Link>}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-muted-foreground">Estimation indicative : emprise {Math.round(q.data.assumptions.emprise * 100)} %, {q.data.assumptions.niveaux} niveaux, rendement {Math.round(q.data.assumptions.rendement * 100)} %. Le règlement de PLU n&apos;est pas appliqué : à vérifier au cas par cas.{q.data.truncated ? " Votre liste est longue : seuls ses premiers biens ont été regroupés." : ""}</p>
          </>
        )}
    </Fenetre>
  );
}
