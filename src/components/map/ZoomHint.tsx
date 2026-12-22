"use client";

import { ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DATA_ZOOM } from "@/config/layers";
import { useUi } from "@/lib/store";

/** Rappel affiché quand la carte est trop éloignée pour montrer les données (au-delà d'un département environ). */
export function ZoomHint() {
  const viewport = useUi((s) => s.viewport);
  if (!viewport || viewport.zoom >= DATA_ZOOM) return null;
  const [w, s, e, n] = viewport.bbox;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-16 z-10 flex justify-center px-3" data-testid="zoom-hint">
      <div className="pointer-events-auto flex items-center gap-3 rounded-full border bg-card/95 px-4 py-2 text-sm shadow-lg backdrop-blur">
        <span>Rapprochez-vous d&apos;une ville pour voir les données.</span>
        <Button size="sm" onClick={() => useUi.getState().fly((w + e) / 2, (s + n) / 2, 11.5)}>
          <ZoomIn className="size-4" /> Se rapprocher
        </Button>
      </div>
    </div>
  );
}
