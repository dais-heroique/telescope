"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, Landmark, MapPin, Search, SquareDashed } from "lucide-react";
import { Input } from "@/components/ui/input";
import { appel } from "@/lib/client";
import { useDebounced } from "@/lib/hooks";
import { useUi } from "@/lib/store";
import type { GeocodeHit } from "@/app/api/geocode/route";

const ICONS = { address: MapPin, municipality: Landmark, parcel: SquareDashed } as const;

export function AddressSearch() {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const dq = useDebounced(q.trim());
  const ref = useRef<HTMLDivElement>(null);
  const fly = useUi((s) => s.fly);
  const select = useUi((s) => s.select);

  const { data, isFetching, error } = useQuery({
    queryKey: ["geocode", dq],
    enabled: dq.length >= 3,
    queryFn: ({ signal }) => appel<{ hits: GeocodeHit[] }>(`/api/geocode?q=${encodeURIComponent(dq)}`, { signal }).then((r) => r.hits),
  });
  // Entrée avant l'arrivée des réponses : on attend celles de ce qui vient d'être tapé
  const [valider, setValider] = useState(false);
  useEffect(() => {
    if (!valider || dq !== q.trim() || isFetching) return;
    setValider(false);
    if (data?.[0]) pick(data[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valider, dq, q, isFetching, data]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  function pick(h: GeocodeHit) {
    fly(h.lng, h.lat, h.zoom);
    if (h.kind === "parcel" && h.idu) select({ idu: h.idu });
    setQ(h.label);
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
      <Input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setValider(false);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => e.key === "Enter" && q.trim().length >= 3 && setValider(true)}
        placeholder="Adresse, commune ou parcelle…"
        title="Ex. : 12 rue de la Paix Annecy · Annecy · 74010 000 AB 0123"
        className="pl-8"
        aria-label="Rechercher une adresse, une commune ou une parcelle"
        role="combobox"
        aria-expanded={open}
        data-testid="search-input"
      />
      {open && dq.length >= 3 && (
        <ul className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-lg border bg-popover p-1 text-sm shadow-lg" role="listbox">
          {isFetching && !data && <li className="px-3 py-2 text-muted-foreground">Recherche…</li>}
          {error && !isFetching && <li role="alert" className="px-3 py-2 text-destructive">{error.message}</li>}
          {data?.length === 0 && <li className="px-3 py-2 text-muted-foreground">Aucun résultat</li>}
          {data?.map((h, i) => {
            const Icon = ICONS[h.kind] ?? Building2;
            return (
              <li key={i} role="option" aria-selected={false}>
                <button className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent" onClick={() => pick(h)}>
                  <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span>
                    <span className="block font-medium">{h.label}</span>
                    {h.context && <span className="block text-xs text-muted-foreground">{h.context}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
