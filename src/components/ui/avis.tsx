"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { useAvis } from "@/lib/avis";

export function Avis() {
  const { texte, ok, n } = useAvis();
  useEffect(() => {
    if (!n) return;
    const t = setTimeout(() => useAvis.setState({ texte: "" }), ok ? 3000 : 8000);
    return () => clearTimeout(t);
  }, [n, ok]);
  if (!texte) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4">
      <p role={ok ? "status" : "alert"} className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-lg border bg-popover px-4 py-2.5 text-sm shadow-xl ${ok ? "" : "border-destructive/50"}`}>
        {texte}
        <button type="button" aria-label="Fermer le message" onClick={() => useAvis.setState({ texte: "" })} className="text-muted-foreground hover:text-foreground"><X className="size-4" /></button>
      </p>
    </div>
  );
}
