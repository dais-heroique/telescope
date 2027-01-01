"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Fenetre } from "@/components/ui/fenetre";
import { offre, type Plan } from "@/config/offres";

export interface Reservee { quoi: string; min: Plan }

/** Fenêtre affichée quand la fonction demandée n'est pas dans l'offre de la personne. */
export function ReserveDialog({ quoi, min, onClose }: Reservee & { onClose: () => void }) {
  const o = offre(min);
  return (
    <Fenetre titre={quoi} large="max-w-sm" onClose={onClose}>
      <p className="mt-1 text-sm text-muted-foreground">Cette fonction est comprise dans l&apos;offre {o.nom}, à {o.prix} € par mois.</p>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Fermer</Button>
        <Button asChild><Link href={`/abonnement?offre=${o.id}`}>Voir l&apos;offre {o.nom}</Link></Button>
      </div>
    </Fenetre>
  );
}
