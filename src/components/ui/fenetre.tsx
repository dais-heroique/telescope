"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/** Échap ferme ce qui est au-dessus, et rien d'autre (la fiche ou le dessin restent en place dessous). */
export function useEchap(fermer: () => void) {
  const f = useRef(fermer);
  useEffect(() => { f.current = fermer; });
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      f.current();
    };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, []);
}

/** Fenêtre posée sur la page : se ferme avec Échap ou en cliquant à côté. */
export function Fenetre({ titre, large = "max-w-lg", onClose, children }: { titre: string; large?: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEchap(onClose);
  useEffect(() => ref.current?.focus(), []);
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onMouseDown={onClose}>
      <div ref={ref} tabIndex={-1} className={`max-h-[88dvh] w-full ${large} overflow-y-auto rounded-xl border bg-popover p-4 shadow-2xl outline-none`} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal aria-label={titre}>
        <h2 className="text-base font-semibold">{titre}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}
