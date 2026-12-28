"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { offre, type Plan } from "@/config/offres";

export interface Reservee { quoi: string; min: Plan }

/** Fenêtre affichée quand la fonction demandée n'est pas dans l'offre de la personne. */
export function ReserveDialog({ quoi, min, onClose }: Reservee & { onClose: () => void }) {
  const o = offre(min);
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onMouseDown={onClose}>
      <div className="w-full max-w-sm rounded-xl border bg-popover p-5 shadow-2xl" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label={`Offre ${o.nom}`}>
        <h2 className="text-base font-semibold">{quoi}</h2>
        <p className="mt-1 text-sm text-muted-foreground">Cette fonction est comprise dans l&apos;offre {o.nom}, à {o.prix} € par mois.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Fermer</Button>
          <Button asChild><Link href={`/abonnement?offre=${o.id}`}>Voir l&apos;offre {o.nom}</Link></Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
